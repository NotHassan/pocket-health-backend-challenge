# System Diagram - Pocket Health Backend

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              CLIENT (Browser/API Consumer)                       │
└─────────────────────────────────────────────────────────────────────────────────┘
                                        │
                                        │ HTTP
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              EXPRESS SERVER (app.ts)                             │
│                                   Port 3000                                      │
│  ┌─────────────────────────────┐    ┌─────────────────────────────────────────┐ │
│  │   POST /upload              │    │   GET /uploads/:uuid                    │ │
│  │   • Multer middleware       │    │   • Serves PNG files                    │ │
│  │   • DICOM validation        │    │   • Returns 404 if not found            │ │
│  │   • Tag extraction (opt)    │    │                                         │ │
│  └─────────────────────────────┘    └─────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────────┘
                    │                                       │
                    │                                       │
                    ▼                                       ▼
┌───────────────────────────────────────┐    ┌─────────────────────────────────────┐
│           DicomService                │    │         File System                  │
│  ┌─────────────────────────────────┐  │    │  ┌─────────────────────────────────┐│
│  │ processDicomFile()              │  │    │  │ /uploads/<uuid>/                ││
│  │ • Parse DICOM binary            │  │    │  │   ├── source.dcm                ││
│  │ • Extract pixel data            │  │    │  │   └── view.png                  ││
│  │ • Get image dimensions          │  │    │  └─────────────────────────────────┘│
│  │ • Generate UUID                 │  │    └─────────────────────────────────────┘
│  │ • Create PNG image              │  │                    ▲
│  └─────────────────────────────────┘  │                    │
│  ┌─────────────────────────────────┐  │                    │
│  │ getDicomTagValue()              │  │    ┌─────────────────────────────────────┐
│  │ • Retrieve metadata tags        │  │    │       FileStorageService            │
│  └─────────────────────────────────┘  │    │  ┌─────────────────────────────────┐│
│  ┌─────────────────────────────────┐  │    │  │ uploadFile()                    ││
│  │ createPngImage() [private]      │──┼───▶│  │ • Save buffer to disk           ││
│  │ • Scale 16-bit to 8-bit gray    │  │    │  │                                 ││
│  │ • Generate PNG stream           │  │    │  │ uploadStream()                  ││
│  └─────────────────────────────────┘  │    │  │ • Save stream to disk           ││
└───────────────────────────────────────┘    │  └─────────────────────────────────┘│
                                             └─────────────────────────────────────┘
```

---

## User Flow 1: Upload DICOM File

```
┌──────────┐     ┌──────────────────────────────────────────────────────────────────┐
│  Client  │     │                         SERVER                                    │
└────┬─────┘     └──────────────────────────────────────────────────────────────────┘
     │                                                                               
     │  1. POST /upload                                                              
     │     Content-Type: multipart/form-data                                         
     │     Body: file=<DICOM file>                                                   
     │     Query: ?tag=0010,0010 (optional)                                          
     │                                                                               
     ▼                                                                               
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  2. MULTER MIDDLEWARE                                                               │
│     • Parses multipart form data                                                    │
│     • Extracts file buffer into req.file                                            │
└─────────────────────────────────────────────────────────────────────────────────────┘
     │                                                                               
     ▼                                                                               
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  3. VALIDATION (app.ts)                                                             │
│     • Check if file exists → 400 "No file uploaded"                                 │
│     • Check DICOM magic bytes at offset 128-132 → 400 "Not valid DICOM"            │
└─────────────────────────────────────────────────────────────────────────────────────┘
     │                                                                               
     ▼                                                                               
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  4. DicomService.processDicomFile(buffer)                                           │
│     ┌───────────────────────────────────────────────────────────────────────────┐   │
│     │ a. Convert Buffer → ArrayBuffer                                           │   │
│     │ b. Parse DICOM using dicom-parser library                                 │   │
│     │ c. Extract pixel data (x7fe00010 element)                                 │   │
│     │ d. Get image dimensions (rows: x00280010, cols: x00280011)                │   │
│     │ e. Generate UUID for unique folder                                        │   │
│     └───────────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────────────┘
     │                                                                               
     ▼                                                                               
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  5. FileStorageService.uploadFile()                                                 │
│     • Save original DICOM → /uploads/<uuid>/source.dcm                              │
└─────────────────────────────────────────────────────────────────────────────────────┘
     │                                                                               
     ▼                                                                               
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  6. DicomService.createPngImage()                                                   │
│     ┌───────────────────────────────────────────────────────────────────────────┐   │
│     │ a. Find min/max pixel values                                              │   │
│     │ b. Scale 16-bit to 8-bit grayscale (0-255)                                │   │
│     │ c. Create PNG with pngjs library                                          │   │
│     │ d. Set RGBA values (grayscale + full opacity)                             │   │
│     └───────────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────────────┘
     │                                                                               
     ▼                                                                               
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  7. FileStorageService.uploadStream()                                               │
│     • Save PNG stream → /uploads/<uuid>/view.png                                    │
└─────────────────────────────────────────────────────────────────────────────────────┘
     │                                                                               
     ▼                                                                               
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  8. OPTIONAL: DicomService.getDicomTagValue()                                       │
│     • If ?tag query param provided, extract metadata value                          │
│     • Return tag value or error if not found                                        │
└─────────────────────────────────────────────────────────────────────────────────────┘
     │                                                                               
     ▼                                                                               
┌──────────┐                                                                          
│  Client  │  ◄── 9. JSON Response:                                                   
└──────────┘       {                                                                  
                     "path": "http://localhost:3000/uploads/<uuid>",                  
                     "tag": "PatientName" (if requested)                              
                   }                                                                  
```

---

## User Flow 2: Retrieve PNG Image

```
┌──────────┐                    ┌─────────────────────────────────────────────────────┐
│  Client  │                    │                      SERVER                          │
└────┬─────┘                    └─────────────────────────────────────────────────────┘
     │                                                                                  
     │  1. GET /uploads/<uuid>                                                          
     │                                                                                  
     ▼                                                                                  
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  2. Route Handler (app.ts)                                                           │
│     • Extract UUID from URL params                                                   │
│     • Build file path: /uploads/<uuid>/view.png                                      │
└─────────────────────────────────────────────────────────────────────────────────────┘
     │                                                                                  
     ▼                                                                                  
┌─────────────────────────────────────────────────────────────────────────────────────┐
│  3. File Existence Check                                                             │
│     ┌─────────────────────────────┐    ┌────────────────────────────────────────┐   │
│     │ File EXISTS                 │    │ File NOT FOUND                         │   │
│     │ → res.sendFile(filePath)    │    │ → 404 { "error": "File not found" }    │   │
│     └─────────────────────────────┘    └────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────────────┘
     │                                                                                  
     ▼                                                                                  
┌──────────┐                                                                           
│  Client  │  ◄── 4. PNG Image (binary) or 404 Error                                   
└──────────┘                                                                           
```

---

## Component Dependency Graph

```
                              ┌─────────────────┐
                              │    index.ts     │
                              │  (Entry Point)  │
                              └────────┬────────┘
                                       │
                                       │ imports & starts
                                       ▼
                              ┌─────────────────┐
                              │     app.ts      │
                              │ (Express App)   │
                              └────────┬────────┘
                                       │
                      ┌────────────────┼────────────────┐
                      │                │                │
                      ▼                ▼                ▼
              ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
              │    multer    │  │   express    │  │DicomService  │
              │  (npm pkg)   │  │  (npm pkg)   │  │              │
              └──────────────┘  └──────────────┘  └──────┬───────┘
                                                        │
                            ┌───────────────────────────┼───────────────────┐
                            │                           │                   │
                            ▼                           ▼                   ▼
                    ┌──────────────┐          ┌──────────────┐     ┌──────────────────┐
                    │ dicom-parser │          │    pngjs     │     │FileStorageService│
                    │  (npm pkg)   │          │  (npm pkg)   │     │                  │
                    └──────────────┘          └──────────────┘     └────────┬─────────┘
                                                                           │
                                                                           ▼
                                                                   ┌──────────────┐
                                                                   │   fs (node)  │
                                                                   │ File System  │
                                                                   └──────────────┘
```

---

## Directory Structure

```
pocket-health-backend-challenge/
│
├── src/
│   ├── index.ts              # Entry point - starts Express server on PORT 3000
│   ├── app.ts                # Express app definition with routes
│   └── services/
│       ├── DicomService.ts   # DICOM processing & PNG generation logic
│       └── FileStorageService.ts  # File storage abstraction layer
│
├── uploads/                  # Runtime-generated directory
│   └── <uuid>/               # Unique folder per upload
│       ├── source.dcm        # Original uploaded DICOM file
│       └── view.png          # Generated PNG image
│
├── tests/
│   ├── _resources/
│   │   └── IM000001.dcm      # Test DICOM file
│   ├── api/
│   │   └── app.test.ts       # API endpoint tests
│   └── services/
│       ├── DicomService.test.ts
│       └── FileStorageService.test.ts
│
├── package.json              # Dependencies & scripts
├── tsconfig.json             # TypeScript configuration
└── jest.config.js            # Test configuration
```

---

## Key Technologies

| Component | Technology | Purpose |
|-----------|------------|---------|
| Web Framework | Express.js | HTTP server & routing |
| File Upload | Multer | Multipart form handling |
| DICOM Parsing | dicom-parser | Medical image format parsing |
| PNG Generation | pngjs | Creating PNG images |
| Unique IDs | uuid | Generating unique folder names |
| Testing | Jest + Supertest | Unit & integration tests |
| Language | TypeScript | Type-safe JavaScript |

---

## Data Flow Summary

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                             │
│   DICOM File (binary)                                                       │
│        │                                                                    │
│        ▼                                                                    │
│   ┌─────────────────┐                                                       │
│   │ DICOM Parser    │──────────────────────────────────────┐                │
│   └────────┬────────┘                                      │                │
│            │                                               │                │
│            ▼                                               ▼                │
│   ┌─────────────────┐                            ┌─────────────────┐        │
│   │ Pixel Data      │                            │ Metadata Tags   │        │
│   │ (16-bit array)  │                            │ (Patient info,  │        │
│   └────────┬────────┘                            │  Study details) │        │
│            │                                     └────────┬────────┘        │
│            ▼                                              │                 │
│   ┌─────────────────┐                                     │                 │
│   │ PNG Generator   │                                     │                 │
│   │ (8-bit scale)   │                                     │                 │
│   └────────┬────────┘                                     │                 │
│            │                                              │                 │
│            ▼                                              ▼                 │
│   ┌─────────────────┐                            ┌─────────────────┐        │
│   │ view.png        │                            │ JSON Response   │        │
│   │ (stored on disk)│                            │ (returned to    │        │
│   └─────────────────┘                            │  client)        │        │
│                                                  └─────────────────┘        │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Design Patterns Used

1. **Dependency Injection**: `DicomService` accepts an optional `FileStorageService` in constructor, allowing for different storage backends (S3, Dropbox, etc.)

2. **Service Layer Pattern**: Business logic is separated into dedicated services (`DicomService`, `FileStorageService`)

3. **Single Responsibility**: Each service has a focused purpose
   - `DicomService`: DICOM parsing and image processing
   - `FileStorageService`: File I/O operations

4. **Middleware Pattern**: Express middleware (`multer`) handles file upload parsing before route handlers
