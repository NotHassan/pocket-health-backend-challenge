import express, { Request, Response } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { DicomService } from "./services/DicomService";
import { PORT } from ".";

const app = express();
const upload = multer();

app.post("/upload", upload.single("file"), async (req: Request, res: Response): Promise<void> => {
  const file = req.file;

  // Check if a file was uploaded.
  if (!file) {
    res.status(400).json({ error: "No file uploaded." });
    return;
  }

  // Check if the file is a valid DICOM file.
  if (file.buffer.toString("utf8", 128, 132) !== "DICM") {
    res.status(400).json({ error: "Uploaded file is not a valid DICOM file." });
    return;
  }

  try {
    const dicomService = new DicomService();

    // Process the uploaded DICOM file.
    const result = await dicomService.processDicomFile(file.buffer);

    // Build the public URL path to the generated PNG file.
    const publicPngPath = "/uploads/" + result.uuid;
    const url = "http://localhost:" + PORT + publicPngPath;

    // If a specific tag is requested, retrieve and return it.
    const requestedTag = req.query.tag as string;
    if (requestedTag) {
      const tagObject = dicomService.getDicomTagValue(result.dataSet, requestedTag);

      if (!tagObject) {
        res.json({
          error: `Tag ${requestedTag} not found in DICOM file.`,
          path: url,
        });
        return;
      }

      res.json({ tag: tagObject.value, path: url });
      return;
    }

    // No tag provided; simply return the file path.
    res.json({ path: url });
    return;
  } catch (err) {
    console.error("Error processing DICOM file:", err);
    res.status(500).json({ error: "Error processing DICOM file" });
    return;
  }
});

app.get("/uploads/:uuid", (req: Request, res: Response): void => {
  const uuid = req.params.uuid;
  const filePath = path.join(__dirname, "..", "uploads", uuid, "view.png");

  // Check if the file exists.
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: "File not found" });
    return;
  }

  res.sendFile(filePath);
  return;
});

export default app;
