import test from "node:test";
import assert from "node:assert/strict";
import { createClaimScanner } from "../public/claim-scanner.js";

const code = "0123456789abcdef".repeat(2);
function card() {
    return {
        input: { value: "typed" }, toggle: {}, notice: {},
        video: { hidden: true, readyState: 2, play: async () => {} }
    };
}

function fixture(detect) {
    const track = new EventTarget();
    let stops = 0;
    track.stop = () => { stops++; };
    const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
    const browser = {
        isSecureContext: true,
        navigator: { mediaDevices: { getUserMedia: async () => stream } },
        BarcodeDetector: class {
            static async getSupportedFormats() { return ["qr_code"]; }
            detect = detect;
        }
    };
    return { browser, stream, scanner: createClaimScanner(browser), stops: () => stops };
}

test("invalid QR preserves typed text, then a valid scan fills the input and releases the camera", async () => {
    const selected = card();
    let frames = 0;
    const f = fixture(() => {
        if (++frames === 1) return [{ rawValue: code.toUpperCase() }];
        assert.equal(selected.input.value, "typed");
        assert.match(selected.notice.textContent, /Invalid claim QR/);
        return [{ rawValue: code }];
    });
    await f.scanner.scan(selected);
    assert.equal(frames, 2);
    assert.equal(selected.input.value, code);
    assert.match(selected.notice.textContent, /QR code detected.*Complete claim/);
    assert.equal(selected.video.srcObject, null);
    assert.equal(selected.video.hidden, true);
    assert.equal(f.stops(), 1);
});

test("switching Ready orders ignores the old order’s delayed result", async () => {
    const pending = Promise.withResolvers(), detecting = Promise.withResolvers();
    const first = card(), second = card();
    const f = fixture(video => {
        if (video === second.video) return [{ rawValue: code }];
        detecting.resolve();
        return pending.promise;
    });
    const oldScan = f.scanner.scan(first);
    await detecting.promise;
    await f.scanner.scan(second);
    pending.resolve([{ rawValue: code }]);
    await oldScan;
    assert.equal(first.input.value, "typed");
    assert.equal(second.input.value, code);
    assert.equal(f.stops(), 2);
});

test("cancel during permission prompt stops a late stream without attaching it", async () => {
    const requested = Promise.withResolvers(), permission = Promise.withResolvers();
    const f = fixture(), selected = card();
    f.browser.navigator.mediaDevices.getUserMedia = () => {
        requested.resolve();
        return permission.promise;
    };
    const scan = f.scanner.scan(selected);
    await requested.promise;
    await f.scanner.scan(selected);
    permission.resolve(f.stream);
    await scan;
    assert.equal(f.stops(), 1);
    assert.equal(selected.video.srcObject, null);
    assert.equal(selected.input.value, "typed");
});

test("ZXing retries unreadable frames and fills the selected input when native QR is unavailable", async () => {
    for (const native of [undefined, { getSupportedFormats: async () => ["code_128"] }]) {
        const f = fixture(), selected = card();
        f.browser.BarcodeDetector = native;
        let frames = 0;
        f.browser.ZXingBrowser = { BrowserQRCodeReader: class {
            decode(video) {
                assert.equal(video, selected.video);
                if (++frames === 1) throw Object.assign(new Error(), { getKind: () => "NotFoundException" });
                return { getText: () => code };
            }
        } };
        await f.scanner.scan(selected);
        assert.equal(selected.input.value, code);
        assert.equal(f.stops(), 1);
    }
});

test("unavailable camera API and camera denial preserve manual entry", async () => {
    for (const unsupported of [true, false]) {
        const f = fixture(), selected = card();
        let requests = 0;
        f.browser.navigator.mediaDevices.getUserMedia = async () => {
            requests++;
            throw new Error("Camera denied");
        };
        if (unsupported) delete f.browser.navigator.mediaDevices;
        await f.scanner.scan(selected);
        assert.equal(requests, unsupported ? 0 : 1);
        assert.equal(selected.input.value, "typed");
        assert.equal(selected.toggle.textContent, "Scan QR");
        assert.match(selected.notice.textContent, /manually/);
    }
});
