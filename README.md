# Pocket Health Backend Challenge

This project is a backend implementation challenge that processes DICOM files uploaded by clients. The server accepts an uploaded DICOM file, parses and extracts its pixel data and metadata, then converts the image data into a viewable PNG file. A unique URL is generated so that the PNG can be retrieved later via an HTTP GET request.

## Table of Contents

- [Installation](#installation)
- [Running Locally](#running-locally)
- [API Endpoints](#api-endpoints)
  - [POST /upload](#post-upload)
  - [GET /uploads/:uuid](#get-uploadsuuid)
- [Testing](#testing)

## Installation

1. **Clone the repository:**

   ```bash
   git clone https://github.com/NotHassan/pocket-health-backend-challenge.git
   cd pocket-health-backend-challenge
   ```

2. **Install dependencies:**

   ```bash
   npm install
   ```

3. **Build:**

   This project is written in TypeScript. You can compile it using the TypeScript compiler:

   ```bash
   npx tsc
   ```

## Running Locally

The server listens on the port defined by the `PORT` environment variable or defaults to port 3000 if not set.

To start the server:

```bash
npm run dev
```

You should see a message in the console similar to:

```
Server is running on port 3000
```

## API Endpoints

### POST /upload

**Description:**

This endpoint accepts a multipart/form-data request with a `file` parameter that contains the DICOM file. Optionally, you can include a `tag` query parameter to retrieve a specific DICOM tag's value.

**Flow:**

1. **File Upload:**

   Uses [Multer](https://www.npmjs.com/package/multer) to handle the file upload.

2. **Processing:**

   - The DICOM file is processed by the `DicomService` which extracts pixel data, converts it into an 8-bit grayscale image, and saves the original DICOM and PNG image to a unique folder under `uploads`.
   - If a `tag` query parameter is provided, the service extracts the corresponding DICOM tag value.

3. **Response:**

   Returns a JSON response with:

   - `"path"`: A URL pointing to the PNG image.
   - `"tag"`: Optional, if a tag is requested and found.

**Example Response:**

```json
{
  "path": "http://localhost:3000/uploads/<uuid>"
}
```

or, if a tag is requested:

```json
{
  "tag": "ExampleTagValue",
  "path": "http://localhost:3000/uploads/<uuid>"
}
```

### GET /uploads/:uuid

**Description:**

Retrieves and serves the PNG image generated from the uploaded DICOM file.

**How It Works:**

- The endpoint maps the given UUID to the corresponding directory under `uploads` and serves the `view.png` file.
- If the file does not exist, it returns a 404 error with a JSON object:

  ```json
  {
    "error": "File not found"
  }
  ```

## Testing

The project includes automated tests to ensure its functionality. To run the tests locally, follow these steps:

1. **Install dependencies:**

   Make sure all dependencies are installed:

   ```bash
   npm install
   ```

2. **Run tests:**

   Use the following command to execute all tests:

   ```bash
   npm test
   ```

   This command runs the tests using the configured testing framework (Jest).
