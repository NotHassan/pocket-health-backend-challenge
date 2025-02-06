import request from "supertest";
import app from "../../src/app";
import path from "path";
import fs from "fs";

describe("API Endpoints", () => {
  describe("POST /upload", () => {
    it("should process a valid DICOM file and return a PNG URL", async () => {
      const dicomFilePath = path.join(__dirname, "../_resources/IM000001.dcm");
      const dicomBuffer = fs.readFileSync(dicomFilePath);
      const res = await request(app).post("/upload").attach("file", dicomBuffer, "IM000001.dcm");
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("path");
    });

    it("should return DICOM header attribute if provided in query param", async () => {
      const dicomFilePath = path.join(__dirname, "../_resources/IM000001.dcm");
      const dicomBuffer = fs.readFileSync(dicomFilePath);

      const res = await request(app)
        .post("/upload?tag=0002,0003")
        .attach("file", dicomBuffer, "IM000001.dcm");

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("path");
      expect(res.body).toHaveProperty("tag");
      expect(res.body.tag).toBe("1.3.12.2.1107.5.2.6.24119.30000013121716094326500000395");
    });

    it("should return an error when no file is uploaded", async () => {
      const res = await request(app).post("/upload");
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("No file uploaded.");
    });

    it("should return an error when the uploaded file is not a valid DICOM file", async () => {
      const dummyBuffer = Buffer.from("Not a valid DICOM file");
      const res = await request(app).post("/upload").attach("file", dummyBuffer, "dummy.txt");
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Uploaded file is not a valid DICOM file.");
    });
  });

  describe("GET /uploads/:uuid", () => {
    it("should return the PNG file when it exists", async () => {
      // Upload a valid DICOM file to generate a PNG file.
      const dicomFilePath = path.join(__dirname, "../_resources/IM000001.dcm");
      const dicomBuffer = fs.readFileSync(dicomFilePath);
      const uploadRes = await request(app)
        .post("/upload")
        .attach("file", dicomBuffer, "IM000001.dcm");

      expect(uploadRes.status).toBe(200);
      expect(uploadRes.body).toHaveProperty("path");

      // Extract the uuid from the returned PNG file path.
      const uploadedPath: string = uploadRes.body.path;
      const uuid = uploadedPath.split("/uploads/")[1];
      expect(uuid).toBeTruthy();

      // Retrieve the PNG file via the GET endpoint.
      const fileRes = await request(app).get(`/uploads/${uuid}`);

      expect(fileRes.status).toBe(200);
      expect(fileRes.headers["content-type"]).toMatch(/image\/png/);
      expect(fileRes.body).toBeInstanceOf(Buffer);
      expect(fileRes.body.length).toBeGreaterThan(0);
    });

    it("should return an error when the PNG file is not found", async () => {
      const nonExistingUUID = "non-existing-uuid";
      const res = await request(app).get(`/uploads/${nonExistingUUID}`);
      expect(res.status).toBe(404);
      expect(res.body.error).toBe("File not found");
    });
  });
});
