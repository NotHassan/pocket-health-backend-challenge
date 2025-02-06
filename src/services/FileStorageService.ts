import fs from "fs";
import path from "path";

export class FileStorageService {
  private storageRoot: string;

  constructor() {
    this.storageRoot = path.join(process.cwd(), "uploads");
  }

  /**
   * Uploads a file using a key (path) and file buffer.
   *
   * @param key The path (key) under the storage root where the file will be saved.
   * @param fileBuffer The file content.
   * @returns A promise that resolves with the full file path.
   */
  public async uploadFile(key: string, fileBuffer: Buffer): Promise<string> {
    const filePath = path.join(this.storageRoot, key);
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(filePath, fileBuffer);
    return filePath;
  }

  /**
   * Uploads a file from a readable stream.
   *
   * @param key The path (key) under the storage root where the file will be saved.
   * @param inputStream The readable stream representing file content.
   * @returns A promise that resolves with the full file path.
   */
  public uploadStream(key: string, inputStream: NodeJS.ReadableStream): Promise<string> {
    return new Promise((resolve, reject) => {
      const filePath = path.join(this.storageRoot, key);
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const writeStream = fs.createWriteStream(filePath);
      inputStream.pipe(writeStream);
      writeStream.on("finish", () => resolve(filePath));
      writeStream.on("error", reject);
    });
  }
}
