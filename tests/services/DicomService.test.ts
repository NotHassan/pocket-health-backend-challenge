import { DicomService } from "../../src/services/DicomService";
import { FileStorageService } from "../../src/services/FileStorageService";
import dicomParser from "dicom-parser";
import fs from "fs";
import path from "path";

// Mock the dicom-parser so that in general our unit tests do not execute its logic.
jest.mock("dicom-parser", () => ({
  parseDicom: jest.fn(),
}));

// Mock the uuid for predictable directory names
jest.mock("uuid", () => ({
  v4: jest.fn().mockReturnValue("test-uuid"),
}));

// Create a mocked FileStorageService
const mockUploadFile = jest.fn();
const mockUploadStream = jest.fn().mockResolvedValue("uploaded_view.png");

const mockFileStorageService = {
  uploadFile: mockUploadFile,
  uploadStream: mockUploadStream,
};

describe("DicomService", () => {
  let dicomService: DicomService;

  beforeEach(() => {
    // Clear mocks before each test.
    mockUploadFile.mockClear();
    mockUploadStream.mockClear();
    (dicomParser.parseDicom as jest.Mock).mockClear();

    dicomService = new DicomService(mockFileStorageService as unknown as FileStorageService);
  });

  describe("processDicomFile", () => {
    it("should process a valid DICOM file successfully", async () => {
      // For this test we use the real dicom-parser implementation.
      (dicomParser.parseDicom as jest.Mock).mockImplementation(
        jest.requireActual("dicom-parser").parseDicom
      );

      // Read the test DICOM file from disk.
      const testDicomFilePath = path.join(__dirname, "../_resources/IM000001.dcm");
      const fileBuffer = fs.readFileSync(testDicomFilePath);

      // Run the method with the actual file buffer.
      const result = await dicomService.processDicomFile(fileBuffer);

      expect(mockUploadFile).toHaveBeenCalledWith("test-uuid/source.dcm", fileBuffer);
      expect(mockUploadStream).toHaveBeenCalledWith("test-uuid/view.png", expect.any(Object));
      expect(result.uuid).toBe("test-uuid");
      expect(result.dataSet.elements["x7fe00010"]).toBeDefined();
    });

    it("should throw an error if pixel data is missing", async () => {
      // Create a fake dataset without the pixel data element.
      const fakeDataSet = {
        elements: {}, // pixel data element missing
        byteArray: new Uint8Array(),
        uint16: () => 2,
        string: () => "",
      };

      (dicomParser.parseDicom as jest.Mock).mockReturnValue(fakeDataSet);
      const fileBuffer = Buffer.from("dummy content");

      await expect(dicomService.processDicomFile(fileBuffer)).rejects.toThrow(
        "Pixel data not found in DICOM file."
      );
    });

    it("should throw an error if image dimensions are missing", async () => {
      // Create dummy pixel data.
      const pixelValues = new Uint16Array([0, 1000, 2000, 3000]);
      const byteArray = new Uint8Array(pixelValues.buffer);

      // Construct a dataset with valid pixel data but missing dimensions.
      const fakeDataSet = {
        elements: {
          x7fe00010: {
            dataOffset: 0,
            length: pixelValues.byteLength,
          },
        },
        byteArray,
        // Return 0 for both dimensions to simulate missing dimensions.
        uint16: (tag: string) => {
          if (tag === "x00280010" || tag === "x00280011") return 0;
          return undefined;
        },
        string: () => "",
      };

      (dicomParser.parseDicom as jest.Mock).mockReturnValue(fakeDataSet);
      const fileBuffer = Buffer.from("dummy content");

      await expect(dicomService.processDicomFile(fileBuffer)).rejects.toThrow(
        "Image dimensions (rows/columns) not found in DICOM file."
      );
    });
  });

  describe("getDicomTagValue", () => {
    it("should return the correct tag value if found", () => {
      // Construct a fake dataset with the desired tag.
      const fakeDataSet = {
        elements: {
          x00020003: {},
        },
        string: (tag: string) => {
          if (tag === "x00020003") return "tag value";
          return "";
        },
      };

      const result = dicomService.getDicomTagValue(fakeDataSet, "0002,0003");
      expect(result).toEqual({ tag: "0002,0003", value: "tag value" });
    });

    it("should return null if the tag is not present", () => {
      // Construct a fake dataset without elements.
      const fakeDataSet = {
        elements: {},
        string: () => "",
      };

      const result = dicomService.getDicomTagValue(fakeDataSet, "0002,0003");
      expect(result).toBeNull();
    });
  });
});
