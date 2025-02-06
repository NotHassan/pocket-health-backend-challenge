import dicomParser from "dicom-parser";
import { v4 as uuidv4 } from "uuid";
import { PNG } from "pngjs";
import { FileStorageService } from "./FileStorageService";

export interface DicomResult {
  uuid: string;
  dataSet: any;
}

export class DicomService {
  private fileStorageService: FileStorageService;

  constructor(fileStorageService?: FileStorageService) {
    // If a storage service is provided, use it; otherwise, use the default local file storage.
    // This allows for multiple methods of storage to be used interchangeably. (s3, dropbox, etc.)
    this.fileStorageService = fileStorageService || new FileStorageService();
  }

  /**
   * Processes a DICOM file from a Buffer.
   *
   * Steps:
   * - Converts the Node.js Buffer to an ArrayBuffer.
   * - Parses the DICOM file.
   * - Validates that pixel data and image dimensions exist.
   * - Creates a unique folder under the "uploads" directory.
   * - Saves the original DICOM file.
   * - Generates a PNG from the pixel data.
   *
   * @param fileBuffer The Buffer containing the DICOM file.
   * @returns An object with a folder UUID (to build public paths) and the parsed DICOM dataset.
   */
  public async processDicomFile(fileBuffer: Buffer): Promise<DicomResult> {
    // Convert fileBuffer to ArrayBuffer
    const arrayBuffer: ArrayBuffer = fileBuffer.buffer.slice(
      fileBuffer.byteOffset,
      fileBuffer.byteOffset + fileBuffer.byteLength
    );
    const options = { TransferSyntaxUID: "1.2.840.10008.1.2" };

    // Parse the DICOM file
    const dataSet = dicomParser.parseDicom(new Uint8Array(arrayBuffer), options);

    // Get the pixel data element
    const pixelDataElement = dataSet.elements.x7fe00010;
    if (!pixelDataElement) {
      throw new Error("Pixel data not found in DICOM file.");
    }
    const pixelData = new Uint16Array(
      dataSet.byteArray.buffer,
      pixelDataElement.dataOffset,
      pixelDataElement.length / 2
    );

    // Get image dimensions
    const rows = dataSet.uint16("x00280010");
    const columns = dataSet.uint16("x00280011");
    if (!rows || !columns) {
      throw new Error("Image dimensions (rows/columns) not found in DICOM file.");
    }

    // Create a new unique directory under the "uploads" folder using a UUID.
    const folderKey = uuidv4();

    // Save the original DICOM file using the dedicated file storage service.
    const dicomFileKey = folderKey + "/source.dcm";
    await this.fileStorageService.uploadFile(dicomFileKey, fileBuffer);

    // Create the PNG from the pixel data.
    const pngFileKey = folderKey + "/view.png";
    await this.createPngImage(pngFileKey, columns, rows, pixelData);

    return { uuid: folderKey, dataSet };
  }

  /**
   * Retrieves a specific DICOM tag's value from the dataset.
   *
   * @param dataSet The parsed DICOM dataset.
   * @param dicomTag The DICOM tag (e.g., "0002,0003").
   * @returns An object with the tag and its value or null if not found.
   */
  public getDicomTagValue(dataSet: any, dicomTag: string): { tag: string; value: string } | null {
    const rawTag = "x" + dicomTag.replace(",", "");

    if (!dataSet.elements[rawTag]) {
      return null;
    }

    const value = dataSet.string(rawTag) || "";

    return { tag: dicomTag, value };
  }

  /**
   * Creates a PNG image from the pixel data.
   * This private method scales the pixel data to 8-bit grayscale and writes the PNG file using the file storage service.
   *
   * @param pngFileKey The key (path) where the PNG file should be stored.
   * @param columns Number of columns (width) of the image.
   * @param rows Number of rows (height) of the image.
   * @param pixelData The pixel data extracted from the DICOM file.
   * @returns The file path of the created PNG image.
   */
  private async createPngImage(
    pngFileKey: string,
    columns: number,
    rows: number,
    pixelData: Uint16Array
  ): Promise<string> {
    let minVal = Infinity;
    let maxVal = -Infinity;
    for (let i = 0; i < pixelData.length; i++) {
      if (pixelData[i] < minVal) minVal = pixelData[i];
      if (pixelData[i] > maxVal) maxVal = pixelData[i];
    }

    const png = new PNG({ width: columns, height: rows });

    for (let i = 0; i < columns * rows; i++) {
      const pixelValue = pixelData[i];
      const scaledValue =
        maxVal !== minVal ? Math.floor(((pixelValue - minVal) * 255) / (maxVal - minVal)) : 0;
      const idx = i * 4;

      png.data[idx] = scaledValue; // R
      png.data[idx + 1] = scaledValue; // G
      png.data[idx + 2] = scaledValue; // B
      png.data[idx + 3] = 255; // A (fully opaque)
    }

    // Use the file storage service to write the PNG image by uploading the stream.
    return await this.fileStorageService.uploadStream(pngFileKey, png.pack());
  }
}
