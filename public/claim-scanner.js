import { isValidClaimCode } from "./claim-validation.js";

const fallback = "Camera scanning is unavailable. Enter the claim code manually.";

async function selectDetector(browser) {
    const Detector = browser.BarcodeDetector;
    try {
        if ((await Detector?.getSupportedFormats())?.includes("qr_code")) {
            return new Detector({ formats: ["qr_code"] });
        }
    } catch {
        // Some platforms expose the native API but cannot initialize its decoder.
    }
    if (!browser.ZXingBrowser) await import("/vendor/zxing-browser.min.js");
    const reader = new browser.ZXingBrowser.BrowserQRCodeReader();
    return {
        detect(video) {
            try {
                return [{ rawValue: reader.decode(video).getText() }];
            } catch (error) {
                // Empty, blurred and partially visible QR frames are normal while aiming.
                if (["NotFoundException", "FormatException", "ChecksumException"].includes(error.getKind?.())) return [];
                throw error;
            }
        }
    };
}

export function createClaimScanner(browser = window) {
    let active;

    function stop(message = "") {
        if (!active) return;
        const { video, toggle, notice } = active.controls;
        active = null;
        video.srcObject?.getTracks().forEach(track => track.stop());
        video.srcObject = null;
        video.hidden = true;
        toggle.textContent = "Scan QR";
        notice.textContent = message;
    }

    async function scan(controls) {
        const cancelling = active?.controls === controls;
        stop();
        if (cancelling) return;
        const { video, input, toggle, notice } = controls;
        // Ignore late permission or detection results after cancellation or a retry.
        const session = { controls };
        active = session;
        const current = () => active === session;
        toggle.textContent = "Cancel scan";
        notice.textContent = "Waiting for camera access…";
        try {
            const media = browser.navigator.mediaDevices;
            if (!browser.isSecureContext || !media?.getUserMedia) {
                stop(fallback);
                return;
            }
            const detector = await selectDetector(browser);
            if (!current()) return;
            const stream = await media.getUserMedia({ video: { facingMode: "environment" }, audio: false });
            if (!current()) {
                stream.getTracks().forEach(track => track.stop());
                return;
            }
            video.srcObject = stream;
            for (const track of stream.getVideoTracks()) {
                track.addEventListener("ended", () => { if (current()) stop(fallback); }, { once: true });
            }
            video.hidden = false;
            await video.play();
            if (!current()) return;
            notice.textContent = "Scanning… Position the customer’s QR code inside the scanning frame.";
            while (current()) {
                if (video.readyState >= 2) {
                    const results = await detector.detect(video);
                    if (!current()) return;
                    const match = results.find(result => isValidClaimCode(result.rawValue));
                    if (match) {
                        input.value = match.rawValue;
                        stop("QR code detected. Review the claim code and select Complete claim.");
                        return;
                    }
                    const invalid = "Invalid claim QR. Try again or enter the code manually.";
                    if (results.length && notice.textContent !== invalid) notice.textContent = invalid;
                }
                await new Promise(resolve => setTimeout(resolve, 200));
            }
        } catch {
            if (current()) stop(fallback);
        }
    }
    return { scan, stop };
}
