# Media Center API Documentation

## Overview
The Media Center provides sellers with a comprehensive file management system for organizing and managing their product images and videos. Files are stored privately by default and can be made public when used in products.

## Authentication
All endpoints require JWT authentication using the seller token.

```
Authorization: Bearer {seller_jwt_token}
```

## Base URL
```
http://localhost:3000/seller/media-center
```

## API Endpoints Quick Reference

### Folder Management
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/folders` | Create new folder |
| GET | `/folders/tree` | Get complete folder hierarchy |
| PUT | `/folders/{folderIdOrId}` | Update folder details |
| DELETE | `/folders/{folderIdOrId}` | Delete folder and all contents |

### File Management
| Method | Endpoint | Description | Limit |
|--------|----------|-------------|-------|
| POST | `/files/upload` | Upload single file | 1 file |
| POST | `/files/bulk-upload` | Upload multiple files | 25 files |
| POST | `/files/bulk-move` | Move files to another folder | 100 files |
| POST | `/files/bulk-copy` | Copy files to another folder | 50 files |
| GET | `/files` | Get files with filtering/pagination | - |
| GET | `/files/stats` | Get media statistics | - |
| PUT | `/files/{fileIdOrId}` | Update file metadata | - |
| DELETE | `/files/{fileIdOrId}` | Delete file from DB and S3 | - |

## File Upload & Folder Behavior

### Upload & File Operation Endpoints
1. **Single Upload:** `POST /files/upload` - Upload ONE file at a time
2. **Bulk Upload:** `POST /files/bulk-upload` - Upload up to 25 files at once
3. **Bulk Move:** `POST /files/bulk-move` - Move up to 100 files to another folder
4. **Bulk Copy:** `POST /files/bulk-copy` - Copy up to 50 files to another folder (with S3 duplication)

### Folder Behavior
- **folderId is OPTIONAL** in both upload endpoints
- **With folderId:** File is stored in the specified folder
- **Without folderId:** File is stored at root level (not in any folder)

### Retrieving Files
When calling `GET /files`, the `folderId` parameter controls what you get:

| folderId Parameter | What You Get |
|-------------------|--------------|
| Not provided | **ALL files** (both in folders and root level) |
| Specific ID (e.g., `MF-LK-EC-12345678`) | Files in that **specific folder only** |
| `none` or `null` | Files **NOT in any folder** (root level only) |

**Examples:**
```http
# Get everything (all files from all folders + root level)
GET /seller/media-center/files

# Get only root level files (no folder)
GET /seller/media-center/files?folderId=none

# Get files from specific folder
GET /seller/media-center/files?folderId=MF-LK-EC-12345678

# Get all images (from everywhere)
GET /seller/media-center/files?fileType=IMAGE

# Get images from specific folder only
GET /seller/media-center/files?fileType=IMAGE&folderId=MF-LK-EC-12345678
```

## Folder Management APIs

### 1. Create Folder
Create a new folder to organize media files.

**Endpoint:** `POST /folders`

**Request Body:**
```json
{
  "name": "Product Images",
  "description": "Main folder for product images",
  "parentId": "MF-LK-EC-12345678", // Optional - for nested folders
  "isPublic": false // Optional - default false
}
```

**Response:**
```json
{
  "success": true,
  "message": "Folder created successfully",
  "data": {
    "id": "clx1234567890",
    "folderId": "MF-LK-EC-12345678",
    "name": "Product Images",
    "description": "Main folder for product images",
    "parentId": null,
    "isPublic": false,
    "sortOrder": 0,
    "fileCount": 0,
    "subfolderCount": 0,
    "createdAt": "2024-01-15T10:30:00.000Z",
    "updatedAt": "2024-01-15T10:30:00.000Z"
  }
}
```

### 2. Get Folder Tree
Get the complete folder hierarchy with file counts. Supports optional name search with fuzzy fallback.

**Endpoint:** `GET /folders/tree`

**Query Parameters:**
- `search` (optional): Filter folders by name — minimum 2 characters, case-insensitive. Uses two-pass search: exact substring match first; if no results, falls back to trigram fuzzy match (handles typos e.g. `produts` → `Products`). Whitespace is trimmed automatically.

**Response:**
```json
{
  "success": true,
  "message": "Folder tree retrieved successfully",
  "data": [
    {
      "id": "clx1234567890",
      "folderId": "MF-LK-EC-12345678",
      "name": "Product Images",
      "description": "Main folder for product images",
      "isPublic": false,
      "fileCount": 5,
      "children": [
        {
          "id": "clx0987654321",
          "folderId": "MF-LK-EC-87654321",
          "name": "Electronics",
          "description": "Electronics product images",
          "isPublic": true,
          "fileCount": 3,
          "children": [],
          "createdAt": "2024-01-15T10:35:00.000Z"
        }
      ],
      "createdAt": "2024-01-15T10:30:00.000Z"
    }
  ]
}
```

### 3. Update Folder
Update folder properties.

**Endpoint:** `PUT /folders/{folderIdOrId}`

**Path Parameter:**
- `folderIdOrId`: Can be either the `folderId` (e.g., `MF-LK-EC-12345678`) or the database `id` (e.g., `clx123...`)

**Request Body:**
```json
{
  "name": "Updated Product Images",
  "description": "Updated description",
  "isPublic": true
}
```

**Examples:**
```http
# Using folderId
PUT /seller/media-center/folders/MF-LK-EC-12345678

# Using database id
PUT /seller/media-center/folders/clx1234567890
```

### 4. Delete Folder
Delete folder and all its contents.

**Endpoint:** `DELETE /folders/{folderIdOrId}`

**Path Parameter:**
- `folderIdOrId`: Can be either the `folderId` (e.g., `MF-LK-EC-12345678`) or the database `id` (e.g., `clx123...`)

**Examples:**
```http
# Using folderId
DELETE /seller/media-center/folders/MF-LK-EC-12345678

# Using database id
DELETE /seller/media-center/folders/clx1234567890
```

**Response:**
```json
{
  "success": true,
  "message": "Folder and all contents deleted successfully"
}
```

## File Management APIs

### 1. Upload File (Single)
Upload **ONE** image or video file at a time.

**Endpoint:** `POST /files/upload`

**Content-Type:** `multipart/form-data`

**Form Fields:**
- `file` (required): The media file (image or video) - **ONE FILE ONLY**
- `folderId` (optional): Folder ID to upload to. If not provided, file will be stored at root level (no folder)
- `altText` (optional): Alt text for accessibility
- `tags` (optional): Array of tags for organization
- `isPublic` (optional): Whether file should be public (default: false)

**File Limits:**
- **Images:** JPEG, PNG, WEBP, GIF (max 10MB each)
  - MIME types: `image/jpeg`, `image/jpg`, `image/png`, `image/webp`, `image/gif`
- **Videos:** MP4 only (max 20MB each)
  - MIME types: `video/mp4`

**Note:** For uploading multiple files at once, use the bulk upload endpoint below.

**Response:**
```json
{
  "success": true,
  "message": "File uploaded successfully",
  "data": {
    "id": "clx0987654321",
    "fileId": "MFL-LK-EC-87654321",
    "originalName": "smartphone.jpg",
    "fileName": "PP-LK-EC-12345678-1705312200000-a1b2c3d4.jpg",
    "fileSize": 2048576,
    "mimeType": "image/jpeg",
    "fileType": "IMAGE",
    "s3Url": "https://portal-lk-bucket.s3.ap-southeast-1.amazonaws.com/...",
    "isPublic": false,
    "tags": ["electronics", "smartphone"],
    "altText": "Product image showing smartphone",
    "createdAt": "2024-01-15T10:35:00.000Z"
  }
}
```

### 1b. Bulk Upload Files (Multiple)
Upload **multiple files at once** (up to 25 files).

**Endpoint:** `POST /files/bulk-upload`

**Content-Type:** `multipart/form-data`

**Form Fields:**
- `files` (required): Array of media files (up to 25 files) - **MULTIPLE FILES**
- `folderId` (optional): Folder ID to upload to. If not provided, files will be stored at root level (no folder)
- `altText` (optional): Alt text for accessibility (applied to all files)
- `tags` (optional): Array of tags for organization (applied to all files)
- `isPublic` (optional): Whether files should be public (default: false)

**File Limits:**
- **Maximum files per request:** 25
- **Images:** JPEG, PNG, WEBP, GIF (max 10MB each)
  - MIME types: `image/jpeg`, `image/jpg`, `image/png`, `image/webp`, `image/gif`
- **Videos:** MP4 only (max 20MB each)
  - MIME types: `video/mp4`

**Response:**
```json
{
  "success": true,
  "message": "Bulk upload completed: 3 successful, 0 failed",
  "data": {
    "successful": [
      {
        "file": {
          "id": "clx0987654321",
          "fileId": "MFL-LK-EC-87654321",
          "originalName": "image1.jpg",
          "fileSize": 1048576,
          "mimeType": "image/jpeg",
          "fileType": "IMAGE",
          "s3Url": "https://portal-lk-bucket.s3.ap-southeast-1.amazonaws.com/...",
          "isPublic": false,
          "tags": ["electronics", "bulk-upload"],
          "createdAt": "2024-01-15T10:35:00.000Z"
        },
        "message": "File uploaded successfully"
      }
    ],
    "failed": [
      {
        "filename": "large-video.mp4",
        "error": "Video size must be under 20MB"
      }
    ],
    "summary": {
      "total": 4,
      "successful": 3,
      "failed": 1
    }
  }
}
```

### 1c. Bulk Move Files
Move multiple files to another folder or root (up to 100 files at once).

**Endpoint:** `POST /files/bulk-move`

**Content-Type:** `application/json`

**Request Body:**
```json
{
  "fileIds": ["MFL-LK-EC-12345ABC", "MFL-LK-EC-67890DEF", "MFL-LK-EC-11111XYZ"],
  "targetFolderId": "MF-LK-EC-87654321"  // Optional - omit or set to null for root
}
```

**Features:**
- **Maximum files per request:** 100
- **Move to folder:** Provide `targetFolderId` to move files to a specific folder
- **Move to root:** Omit `targetFolderId` or set to `null` to move files to root level
- **No S3 operation:** Files stay in the same S3 location (only database record updated)
- **Partial success:** If some files fail, others will still be moved successfully

**Response:**
```json
{
  "success": true,
  "message": "Bulk move completed: 3 successful, 0 failed",
  "data": {
    "successful": [
      {
        "fileId": "MFL-LK-EC-12345ABC",
        "fileName": "product-image-1.jpg",
        "fromFolder": "clx1111111111",
        "toFolder": "clx2222222222",
        "toFolderName": "Electronics"
      },
      {
        "fileId": "MFL-LK-EC-67890DEF",
        "fileName": "product-image-2.jpg",
        "fromFolder": "clx1111111111",
        "toFolder": "clx2222222222",
        "toFolderName": "Electronics"
      },
      {
        "fileId": "MFL-LK-EC-11111XYZ",
        "fileName": "product-image-3.jpg",
        "fromFolder": null,
        "toFolder": "clx2222222222",
        "toFolderName": "Electronics"
      }
    ],
    "failed": [],
    "summary": {
      "total": 3,
      "successful": 3,
      "failed": 0
    }
  }
}
```

**Error Response Example:**
```json
{
  "success": true,
  "message": "Bulk move completed: 2 successful, 1 failed",
  "data": {
    "successful": [...],
    "failed": [
      {
        "fileId": "MFL-LK-EC-99999XXX",
        "error": "File not found"
      }
    ],
    "summary": {
      "total": 3,
      "successful": 2,
      "failed": 1
    }
  }
}
```

### 1d. Bulk Copy Files
Copy multiple files to another folder or root (up to 50 files at once). Creates duplicates in S3 with new file IDs.

**Endpoint:** `POST /files/bulk-copy`

**Content-Type:** `application/json`

**Request Body:**
```json
{
  "fileIds": ["MFL-LK-EC-12345ABC", "MFL-LK-EC-67890DEF"],
  "targetFolderId": "MF-LK-EC-99999NEW"  // Optional - omit or set to null for root
}
```

**Features:**
- **Maximum files per request:** 50
- **Copy to folder:** Provide `targetFolderId` to copy files to a specific folder
- **Copy to root:** Omit `targetFolderId` or set to `null` to copy files to root level
- **S3 duplication:** Files are actually copied in S3 (creates new physical files)
- **New file IDs:** Each copy gets a new unique `fileId` (e.g., `MFL-LK-EC-88888NEW`)
- **Metadata preserved:** Tags, altText, and other metadata are copied from originals
- **Partial success:** If some files fail, others will still be copied successfully

**Response:**
```json
{
  "success": true,
  "message": "Bulk copy completed: 2 successful, 0 failed",
  "data": {
    "successful": [
      {
        "originalFileId": "MFL-LK-EC-12345ABC",
        "newFileId": "MFL-LK-EC-88888NEW",
        "fileName": "product-image-1.jpg",
        "toFolder": "clx3333333333",
        "toFolderName": "Copied Images",
        "s3Url": "https://portal-lk-bucket.s3.ap-southeast-1.amazonaws.com/Ecommerce/Private/Seller/MediaCenter/PP-LK-EC-12345678/images/PP-LK-EC-12345678-1705312200000-x9y8z7w6.jpg"
      },
      {
        "originalFileId": "MFL-LK-EC-67890DEF",
        "newFileId": "MFL-LK-EC-77777NEW",
        "fileName": "product-image-2.jpg",
        "toFolder": "clx3333333333",
        "toFolderName": "Copied Images",
        "s3Url": "https://portal-lk-bucket.s3.ap-southeast-1.amazonaws.com/Ecommerce/Private/Seller/MediaCenter/PP-LK-EC-12345678/images/PP-LK-EC-12345678-1705312300000-a1b2c3d4.jpg"
      }
    ],
    "failed": [],
    "summary": {
      "total": 2,
      "successful": 2,
      "failed": 0
    }
  }
}
```

**Use Cases:**
- **Duplicate assets:** Create copies of files for different product variants
- **Cross-folder reuse:** Use same image in multiple categories without moving original
- **Backup:** Create safety copies before making changes
- **Template files:** Duplicate base images for customization

**Important Notes:**
- Copy operation **doubles storage usage** (creates new S3 objects)
- Original files remain unchanged and in their original location
- Each copy is an independent file with its own lifecycle
- Copies do NOT maintain a link to the original file

### 2. Get Files
Get paginated list of files with filtering.

**Endpoint:** `GET /files`

**Query Parameters:**
- `folderId` (optional): 
  - **Not provided**: Returns ALL files (both in folders and without folders)
  - **Specific folder ID** (e.g., `MF-LK-EC-12345678`): Returns files in that specific folder only
  - **`none` or `null`**: Returns only files that are NOT in any folder (root level files)
- `fileType` (optional): `IMAGE` or `VIDEO`
- `isPublic` (optional): `true` or `false`
- `search` (optional): Two-pass fuzzy search — pass 1 does case-insensitive substring match across `originalName`, `altText`, and `tags` (exact). If pass 1 returns no results, pass 2 runs trigram fuzzy match on `originalName` and `altText` (handles typos). `tags` is always exact — never fuzzy. Input is trimmed automatically.
- `sortBy` (optional): `name`, `createdAt`, `updatedAt`, `fileSize`, `usageCount`
- `sortOrder` (optional): `asc` or `desc`
- `page` (optional): Page number (default: 1)
- `limit` (optional): Items per page (default: 20, max: 100)

**Examples:**
```http
# Get ALL files (with and without folders)
GET /files

# Get all images (from all folders and root)
GET /files?fileType=IMAGE

# Get files from a specific folder
GET /files?folderId=MF-LK-EC-12345678

# Get files that are NOT in any folder (root level only)
GET /files?folderId=none

# Get all private images from all locations
GET /files?fileType=IMAGE&isPublic=false

# Get images from specific folder with pagination
GET /files?fileType=IMAGE&folderId=MF-LK-EC-12345678&page=1&limit=10
```

**Response:**
```json
{
  "success": true,
  "message": "Files retrieved successfully",
  "data": {
    "files": [
      {
        "id": "clx0987654321",
        "fileId": "MFL-LK-EC-87654321",
        "originalName": "smartphone.jpg",
        "fileName": "PP-LK-EC-12345678-1705312200000-a1b2c3d4.jpg",
        "fileSize": 2048576,
        "mimeType": "image/jpeg",
        "fileType": "IMAGE",
        "s3Url": "https://portal-lk-bucket.s3.ap-southeast-1.amazonaws.com/...",
        "folderId": "clx1234567890",
        "folderName": "Electronics",
        "isPublic": false,
        "isUsedInProducts": false,
        "usageCount": 0,
        "processingStatus": "COMPLETED",
        "tags": ["electronics", "smartphone"],
        "altText": "Product image showing smartphone",
        "createdAt": "2024-01-15T10:35:00.000Z",
        "updatedAt": "2024-01-15T10:35:00.000Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 25,
      "totalPages": 3,
      "hasNext": true,
      "hasPrev": false
    }
  }
}
```

### 3. Get Media Statistics
Get statistics about media files.

**Endpoint:** `GET /files/stats`

**Response:**
```json
{
  "success": true,
  "message": "Statistics retrieved successfully",
  "data": {
    "totalFiles": 25,
    "totalFolders": 5,
    "totalSize": 52428800,
    "imageCount": 20,
    "videoCount": 5,
    "publicFiles": 8,
    "privateFiles": 17,
    "usedInProducts": 3
  }
}
```

### 4. Update File
Update file metadata or move to different folder.

**Endpoint:** `PUT /files/{fileIdOrId}`

**Path Parameter:**
- `fileIdOrId`: Can be either the `fileId` (e.g., `MFL-LK-EC-87654321`) or the database `id` (e.g., `clx789...`)

**Request Body:**
```json
{
  "folderId": "MF-LK-EC-87654321",
  "altText": "Updated description",
  "tags": ["electronics", "smartphone", "featured"],
  "isPublic": true
}
```

**Note:** The `folderId` in the request body can also be either the folder's `folderId` or database `id`.

**Examples:**
```http
# Using fileId
PUT /seller/media-center/files/MFL-LK-EC-87654321

# Using database id
PUT /seller/media-center/files/clx0987654321
```

### 5. Delete File
Delete file from both database and S3 storage.

**Endpoint:** `DELETE /files/{fileIdOrId}`

**Path Parameter:**
- `fileIdOrId`: Can be either the `fileId` (e.g., `MFL-LK-EC-87654321`) or the database `id` (e.g., `clx789...`)

**Examples:**
```http
# Using fileId
DELETE /seller/media-center/files/MFL-LK-EC-87654321

# Using database id
DELETE /seller/media-center/files/clx0987654321
```

**Response:**
```json
{
  "success": true,
  "message": "File deleted successfully"
}
```

## S3 Storage Structure

Files are organized in S3 with the following structure:

```
portal-lk-bucket/
└── Ecommerce/
    ├── Public/                    # Public files (accessible without auth)
    │   └── Seller/
    │       └── MediaCenter/
    │           └── {partnerId}/
    │               ├── images/
    │               └── videos/
    └── Private/                   # Private files (seller only)
        └── Seller/
            └── MediaCenter/
                └── {partnerId}/
                    ├── images/
                    └── videos/
```

## Privacy & Visibility Rules

### Private Files (Default)
- Only accessible by the owning seller
- Stored in `Private/` S3 path
- Require authentication to access

### Public Files
- Accessible without authentication
- Stored in `Public/` S3 path
- Can be used in product listings
- Become public when:
  - Seller manually sets `isPublic: true`
  - File is used in a product listing

### Usage Tracking
- `isUsedInProducts`: Boolean flag indicating if file is used in products
- `usageCount`: Number of times file is used across products
- Files in use cannot be deleted (protection against broken product images)

## Error Responses

### 400 Bad Request
```json
{
  "success": false,
  "message": "Folder with this name already exists in the same location",
  "error": "Bad Request",
  "statusCode": 400
}
```

### 401 Unauthorized
```json
{
  "success": false,
  "message": "Unauthorized",
  "error": "Unauthorized",
  "statusCode": 401
}
```

### 404 Not Found
```json
{
  "success": false,
  "message": "Folder not found",
  "error": "Not Found",
  "statusCode": 404
}
```

### 413 Payload Too Large
```json
{
  "success": false,
  "message": "File size must be under 10MB",
  "error": "Payload Too Large",
  "statusCode": 413
}
```

## File Upload Validation

### Size Limits
- **Images:** Maximum 10MB each
- **Videos:** Maximum 20MB each
- **Bulk Upload:** Maximum 25 files per request
- **Bulk Move:** Maximum 100 files per request
- **Bulk Copy:** Maximum 50 files per request (due to S3 copy operations)

### Supported Formats
- **Images:** JPEG, JPG, PNG, WEBP, GIF
  - MIME types: `image/jpeg`, `image/jpg`, `image/png`, `image/webp`, `image/gif`
- **Videos:** MP4 only
  - MIME types: `video/mp4`

### Validation Rules
- File type validation based on MIME type
- File size validation before upload
- Filename sanitization for S3 storage
- Unique filename generation to prevent conflicts

## Integration with Product Listing

When sellers create products (future implementation):

1. **Media Selection:** Sellers can browse their media center
2. **File Usage:** Selected files are marked as `isUsedInProducts: true`
3. **Visibility Change:** Files automatically become public when used
4. **Usage Tracking:** `usageCount` is incremented
5. **Deletion Protection:** Files in use cannot be deleted

## Best Practices

### Organization
- Create folders to organize content by category
- Use descriptive folder names and descriptions
- Utilize tags for better searchability
- Add alt text for accessibility compliance

### File Management
- Upload high-quality images for better product presentation
- Use appropriate file formats (JPEG for photos, PNG for graphics)
- Keep file sizes reasonable for faster loading
- Regularly review and clean up unused files

### Bulk Operations
- **Use Bulk Move when:**
  - Reorganizing folder structure
  - Files need to change location permanently
  - You want to save storage space (no duplication)
  - Fast operation needed (no S3 copy required)
- **Use Bulk Copy when:**
  - Files need to exist in multiple locations
  - Creating backups or variants
  - Original files must remain untouched
  - Files will be modified independently after copying
- **Performance:**
  - Move operations are faster (database-only)
  - Copy operations take longer (S3 duplication involved)
  - Both support partial success (continue on errors)

### Privacy
- Keep files private until ready for public use
- Review public files periodically
- Use folder-level privacy settings for bulk management

## Rate Limits

- **File Upload:** 10 files per minute per seller
- **API Calls:** 100 requests per minute per seller
- **Storage:** 1GB total storage per seller (configurable)

## Monitoring & Analytics

The system tracks:
- Upload frequency and file sizes
- Storage usage per seller
- File access patterns
- Popular file types and formats
- Usage in product listings