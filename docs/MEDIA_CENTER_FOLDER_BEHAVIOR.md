# Media Center - Folder Behavior Summary

## Quick Answers to Your Questions

### 1. Can `/seller/media-center/files/upload` upload multiple files?
**NO** - This endpoint uploads **ONE file at a time**.

For multiple files, use:
```
POST /seller/media-center/files/bulk-upload
```
(Up to 25 files at once)

---

### 2. Is `folderId` required in upload?
**NO** - `folderId` is **OPTIONAL**.

**Behavior:**
- ✅ **With folderId:** File is stored in that folder
- ✅ **Without folderId:** File is stored at root level (no folder)

**Example:**
```json
// Upload to specific folder
{
  "folderId": "MF-LK-EC-12345678",
  "altText": "Product image",
  "isPublic": false
}

// Upload to root level (no folder)
{
  "altText": "Product image",
  "isPublic": false
}
```

---

### 3. When getting all images, does it include non-folder images?
**YES** - By default, `GET /files` returns **ALL files** (both in folders and root level).

## File Retrieval Options

| API Call | What You Get |
|----------|--------------|
| `GET /files` | **ALL files** (folders + root) |
| `GET /files?folderId=MF-LK-EC-12345678` | Files in **specific folder only** |
| `GET /files?folderId=none` | Files **NOT in any folder** (root only) |
| `GET /files?fileType=IMAGE` | **All images** (folders + root) |
| `GET /files?fileType=IMAGE&folderId=none` | **Root level images only** |

## Practical Examples

### Upload Files

```bash
# Upload single file to root level
POST /seller/media-center/files/upload
Content-Type: multipart/form-data

file: image1.jpg
altText: "Product image"
isPublic: false
# No folderId = stored at root

# Upload single file to folder
POST /seller/media-center/files/upload
Content-Type: multipart/form-data

file: image2.jpg
folderId: "MF-LK-EC-12345678"
altText: "Product image"
isPublic: false

# Upload 10 files at once to root level
POST /seller/media-center/files/bulk-upload
Content-Type: multipart/form-data

files: [image1.jpg, image2.jpg, ..., image10.jpg]
tags: ["electronics", "bulk-upload"]
# No folderId = all stored at root

# Upload 10 files at once to specific folder
POST /seller/media-center/files/bulk-upload
Content-Type: multipart/form-data

files: [image1.jpg, image2.jpg, ..., image10.jpg]
folderId: "MF-LK-EC-12345678"
tags: ["electronics", "bulk-upload"]
```

### Retrieve Files

```bash
# Get ALL files (everything)
GET /seller/media-center/files

# Get only root level files (no folder)
GET /seller/media-center/files?folderId=none

# Get files from specific folder
GET /seller/media-center/files?folderId=MF-LK-EC-12345678

# Get all images from everywhere
GET /seller/media-center/files?fileType=IMAGE

# Get all images from root level only
GET /seller/media-center/files?fileType=IMAGE&folderId=none

# Get all images from specific folder
GET /seller/media-center/files?fileType=IMAGE&folderId=MF-LK-EC-12345678

# Get all private images from everywhere
GET /seller/media-center/files?fileType=IMAGE&isPublic=false

# Get all private images from root level only
GET /seller/media-center/files?fileType=IMAGE&isPublic=false&folderId=none
```

## File Organization Strategy

### Option 1: Use Folders (Recommended)
```
Media Center
├── Electronics/
│   ├── image1.jpg
│   └── image2.jpg
├── Clothing/
│   ├── image3.jpg
│   └── image4.jpg
└── Accessories/
    └── image5.jpg
```

### Option 2: Root Level Only
```
Media Center (Root)
├── image1.jpg
├── image2.jpg
├── image3.jpg
├── image4.jpg
└── image5.jpg
```

### Option 3: Mixed (Both)
```
Media Center
├── Electronics/
│   ├── image1.jpg
│   └── image2.jpg
├── image3.jpg (root level)
├── image4.jpg (root level)
└── Clothing/
    └── image5.jpg
```

## Key Points

1. **Single vs Bulk Upload:**
   - `/upload` = 1 file only
   - `/bulk-upload` = up to 25 files

2. **Folder is Optional:**
   - Files can exist without folders (root level)
   - Files can be organized in folders
   - You can have both

3. **Getting Files:**
   - No `folderId` = get everything
   - `folderId=none` = get root level only
   - `folderId=MF-LK-EC-xxx` = get specific folder only

4. **Privacy:**
   - All files are private by default
   - Only the uploading seller can see their files
   - Files become public when used in products or manually set

5. **File Limits:**
   - Images: max 10MB each
   - Videos: max 20MB each
   - Bulk upload: max 25 files per request
