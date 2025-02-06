import fs from "fs";
import path from "path";
import { PassThrough } from "stream";
import { FileStorageService } from "../../src/services/FileStorageService";

describe("FileStorageService", () => {
  let fileStorageService: FileStorageService;

  beforeEach(() => {
    fileStorageService = new FileStorageService();
  });

  afterEach(() => {
    // Restore all mocks after each test
    jest.restoreAllMocks();
  });

  describe("uploadFile", () => {
    it("should create directories and write file using provided buffer", async () => {
      const testBuffer = Buffer.from("Test file content");
      const testKey = "testDir/testFile.txt";
      const expectedFilePath = path.join(process.cwd(), "uploads", testKey);

      // Mock the mkdir and writeFile functions.
      const mkdirSpy = jest.spyOn(fs.promises, "mkdir").mockResolvedValue(undefined);
      const writeFileSpy = jest.spyOn(fs.promises, "writeFile").mockResolvedValue();

      const resultPath = await fileStorageService.uploadFile(testKey, testBuffer);

      expect(resultPath).toEqual(expectedFilePath);
      expect(mkdirSpy).toHaveBeenCalledWith(path.dirname(expectedFilePath), { recursive: true });
      expect(writeFileSpy).toHaveBeenCalledWith(expectedFilePath, testBuffer);
    });
  });

  describe("uploadStream", () => {
    it("should upload stream and resolve with file path when finish event is emitted", async () => {
      const testKey = "streamDir/testStream.txt";
      const expectedFilePath = path.join(process.cwd(), "uploads", testKey);

      // Mock the mkdirSync function.
      const mkdirSyncSpy = jest.spyOn(fs, "mkdirSync").mockImplementation(() => undefined);

      // Create a fake write stream using PassThrough.
      // The PassThrough stream is both readable and writable and emits events.
      const fakeWriteStream = new PassThrough();
      const createWriteStreamSpy = jest
        .spyOn(fs, "createWriteStream")
        .mockReturnValue(fakeWriteStream as any);

      // Create a fake readable stream (could also be a PassThrough)
      const fakeInputStream = new PassThrough();

      // Invoke the method. It will start piping the fakeInputStream into fakeWriteStream.
      const uploadPromise = fileStorageService.uploadStream(testKey, fakeInputStream);

      // Manually emit the "finish" event on the fake write stream to resolve the promise.
      fakeWriteStream.emit("finish");

      const resultPath = await uploadPromise;

      expect(resultPath).toEqual(expectedFilePath);
      expect(mkdirSyncSpy).toHaveBeenCalledWith(path.dirname(expectedFilePath), {
        recursive: true,
      });
      expect(createWriteStreamSpy).toHaveBeenCalledWith(expectedFilePath);
    });

    it("should reject if an error event is emitted from the write stream", async () => {
      const testKey = "errorDir/testError.txt";
      const expectedFilePath = path.join(process.cwd(), "uploads", testKey);

      // Mock the mkdirSync function.
      const mkdirSyncSpy = jest.spyOn(fs, "mkdirSync").mockImplementation(() => undefined);

      const fakeWriteStream = new PassThrough();
      const createWriteStreamSpy = jest
        .spyOn(fs, "createWriteStream")
        .mockReturnValue(fakeWriteStream as any);

      const fakeInputStream = new PassThrough();

      const uploadPromise = fileStorageService.uploadStream(testKey, fakeInputStream);

      // Emit an "error" event from the fake write stream
      const errorMsg = new Error("Stream error");
      fakeWriteStream.emit("error", errorMsg);

      await expect(uploadPromise).rejects.toThrow("Stream error");
      expect(createWriteStreamSpy).toHaveBeenCalledWith(expectedFilePath);
    });
  });
});
