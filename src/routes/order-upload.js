import multer from "multer";
import { requireValue, validateSpecs } from "../services/pricing.js";

const parse = multer({
    storage: multer.memoryStorage(),
    defParamCharset: "utf8",
    limits: {fileSize: 5000000, files: 1, fields: 7, parts: 8, fieldSize: 8192, fieldNameSize: 32, fieldNestingDepth: 0}
}).single("document");

let active = 0;
export async function saveUpload(req, res, db, args) {
    requireValue(req.user.role === "customer", "FORBIDDEN", "Only customers can submit documents.");
    requireValue(req.is("multipart/form-data"), "INVALID", "Submit the print specifications as a PDF form.");
    requireValue(active < 2, "UNAVAILABLE", "Two uploads are in progress. Please try again.");
    active++;
    try {
        await new Promise((resolve, reject) => parse(req, res, error => error ? reject(error) : resolve()))
            .catch(error => {
                requireValue(error.code !== "LIMIT_FILE_SIZE", "TOO_LARGE", "The PDF exceeds 5 MB.");
                requireValue(false, "INVALID", "Invalid upload. Use one PDF and the requested printing fields.");
            });
        const input = {...req.body};
        for (const field of [Object.hasOwn(input,"pages") ? "pages" : "totalPages", "copies"]) {
            requireValue(typeof input[field] === "string" && /^\d+$/.test(input[field]),
                "INVALID", "Enter whole numbers for pages and copies.");
            input[field] = Number(input[field]);
        }
        validateSpecs(input);
        if (req.file) {
            const name = req.file.originalname.trim();
            requireValue(req.file.mimetype === "application/pdf" && /^.+\.pdf$/iu.test(name) &&
                !/[\p{Cc}\p{Cf}<>:"/\\|?*]/u.test(name) && [...name].length <= 255,
                "INVALID", "Select a PDF with a valid display filename.");
            input.filename = name;
        }
        return await db.execute("saveOrder", {...args, input, pdf:req.file?.buffer});
    } finally {
        // Hold the slot until the worker finishes using the uploaded bytes.
        active--;
    }
}
