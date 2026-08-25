# Postman Testing Guide - E-Commerce Authentication API

## 🚀 Quick Setup

### Step 1: Open Postman
Download from: https://www.postman.com/downloads/

### Step 2: Create New Collection
1. Click "New" → "Collection"
2. Name it: "E-Commerce Auth API"
3. Save

---

## 📝 Complete Testing Flow

### Test 1: Send OTP (Initiate Signup)

**Create New Request:**
1. Click "Add Request" in your collection
2. Name: "1. Send OTP"
3. Method: **POST**
4. URL: `http://localhost:3000/auth/signup/mobile`

**Headers:**
```
Content-Type: application/json
```

**Body:**
1. Select "Body" tab
2. Choose "raw"
3. Select "JSON" from dropdown
4. Paste this:

```json
{
  "mobile": "771234567",
  "termsAccepted": true
}
```

**Click "Send"**

**Expected Response (200 OK):**
```json
{
  "message": "OTP sent successfully to your mobile number",
  "mobile": "771234567",
  "expiresAt": "2025-11-19T13:05:00.000Z",
  "resendCooldown": 60
}
```

**⚠️ IMPORTANT:** Check your server console/terminal for the OTP code!
You'll see something like:
```
OTP for 771234567: 123456 (expires at ...)
```

---

### Test 2: Verify OTP

**Create New Request:**
1. Click "Add Request"
2. Name: "2. Verify OTP"
3. Method: **POST**
4. URL: `http://localhost:3000/auth/signup/verify-otp`

**Headers:**
```
Content-Type: application/json
```

**Body (raw JSON):**
```json
{
  "mobile": "771234567",
  "code": "123456"
}
```
*Replace "123456" with the actual OTP from your console*

**Click "Send"**

**Expected Response (200 OK):**
```json
{
  "message": "OTP verified successfully",
  "mobile": "771234567",
  "nextStep": "set-password"
}
```

---

### Test 3: Set Password (Complete Registration)

**Create New Request:**
1. Click "Add Request"
2. Name: "3. Set Password"
3. Method: **POST**
4. URL: `http://localhost:3000/auth/signup/set-password`

**Headers:**
```
Content-Type: application/json
```

**Body (raw JSON):**
```json
{
  "mobile": "771234567",
  "password": "MyP@ssw0rd123",
  "confirmPassword": "MyP@ssw0rd123"
}
```

**Click "Send"**

**Expected Response (201 Created):**
```json
{
  "message": "Registration completed successfully",
  "user": {
    "id": "PL-USER-LK-7G92KX34",
    "mobile": "771234567",
    "mobileVerified": true,
    "createdAt": "2025-11-19T12:00:00.000Z"
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjbHh4eHh4IiwidXNlcklkIjoiUEwtVVNFUi1MSy03RzkyS1gzNCIsIm1vYmlsZSI6Ijc3MTIzNDU2NyIsImlhdCI6MTczMjAyNDgwMCwiZXhwIjoxNzMyNjI5NjAwfQ.xxxxxxxxxxxxx"
}
```

**⚠️ SAVE THE TOKEN!** You'll need it for protected routes.

---

### Test 4: Resend OTP (Optional)

**Create New Request:**
1. Click "Add Request"
2. Name: "4. Resend OTP"
3. Method: **POST**
4. URL: `http://localhost:3000/auth/signup/resend-otp`

**Headers:**
```
Content-Type: application/json
```

**Body (raw JSON):**
```json
{
  "mobile": "771234567"
}
```

**Click "Send"**

**Expected Response (200 OK):**
```json
{
  "message": "OTP resent successfully",
  "mobile": "771234567",
  "expiresAt": "2025-11-19T13:10:00.000Z",
  "resendCooldown": 60
}
```

**Note:** You must wait 60 seconds between resend requests.

---

### Test 5: Get Profile (Protected Route)

**Create New Request:**
1. Click "Add Request"
2. Name: "5. Get Profile"
3. Method: **GET**
4. URL: `http://localhost:3000/auth/profile`

**Headers:**
```
Authorization: Bearer YOUR_JWT_TOKEN_HERE
```

**How to add Authorization:**
1. Go to "Headers" tab
2. Add new header:
   - Key: `Authorization`
   - Value: `Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...` (paste your token from Test 3)

**OR use Authorization tab:**
1. Click "Authorization" tab
2. Type: Select "Bearer Token"
3. Token: Paste your JWT token

**Click "Send"**

**Expected Response (200 OK):**
```json
{
  "user": {
    "id": "clxxxxxxx",
    "userId": "PL-USER-LK-7G92KX34",
    "mobile": "771234567",
    "email": null
  }
}
```

---

## 🧪 Testing Different Scenarios

### Test: Invalid Mobile Format (Should Fail)

**Request:**
```json
{
  "mobile": "0771234567",
  "termsAccepted": true
}
```

**Expected Response (400 Bad Request):**
```json
{
  "message": [
    "Mobile number must start with 7 and have exactly 9 digits (without leading 0)"
  ],
  "error": "Bad Request",
  "statusCode": 400
}
```

---

### Test: Terms Not Accepted (Should Fail)

**Request:**
```json
{
  "mobile": "771234567",
  "termsAccepted": false
}
```

**Expected Response (400 Bad Request):**
```json
{
  "message": [
    "Please agree to terms to sign up"
  ],
  "error": "Bad Request",
  "statusCode": 400
}
```

---

### Test: Duplicate Mobile (Should Fail)

Try to register the same mobile number twice.

**Expected Response (409 Conflict):**
```json
{
  "message": "This mobile number is already registered",
  "error": "Conflict",
  "statusCode": 409
}
```

---

### Test: Invalid OTP (Should Fail)

**Request:**
```json
{
  "mobile": "771234567",
  "code": "000000"
}
```

**Expected Response (400 Bad Request):**
```json
{
  "message": "Invalid OTP code",
  "error": "Bad Request",
  "statusCode": 400
}
```

---

### Test: Weak Password (Should Fail)

**Request:**
```json
{
  "mobile": "771234567",
  "password": "weak",
  "confirmPassword": "weak"
}
```

**Expected Response (400 Bad Request):**
```json
{
  "message": [
    "Password must be at least 8 characters long",
    "Password must contain at least 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special character (@, #, &, *, etc.)"
  ],
  "error": "Bad Request",
  "statusCode": 400
}
```

---

### Test: Password Mismatch (Should Fail)

**Request:**
```json
{
  "mobile": "771234567",
  "password": "MyP@ssw0rd123",
  "confirmPassword": "DifferentP@ss123"
}
```

**Expected Response (400 Bad Request):**
```json
{
  "message": "Password does not match",
  "error": "Bad Request",
  "statusCode": 400
}
```

---

## 📋 Postman Collection Variables

To make testing easier, set up collection variables:

1. Click on your collection
2. Go to "Variables" tab
3. Add these variables:

| Variable | Initial Value | Current Value |
|----------|--------------|---------------|
| baseUrl | http://localhost:3000 | http://localhost:3000 |
| mobile | 771234567 | 771234567 |
| token | | (will be set after login) |

4. Update your requests to use variables:
   - URL: `{{baseUrl}}/auth/signup/mobile`
   - Body: `"mobile": "{{mobile}}"`
   - Authorization: `Bearer {{token}}`

---

## 🔄 Complete Test Flow (Step by Step)

### Flow 1: Successful Registration

1. **Send OTP** → Get OTP from console
2. **Verify OTP** → Use OTP from step 1
3. **Set Password** → Get JWT token
4. **Get Profile** → Use JWT token from step 3

### Flow 2: Test with Different Mobile

1. Change mobile to `772345678`
2. Repeat Flow 1

### Flow 3: Test Resend OTP

1. **Send OTP** → Get first OTP
2. Wait 60 seconds
3. **Resend OTP** → Get new OTP
4. **Verify OTP** → Use new OTP
5. **Set Password** → Complete registration

---

## 🎯 Quick Tips

### Tip 1: Save Responses
Click "Save Response" to keep examples for reference.

### Tip 2: Use Tests Tab
Add automatic tests in the "Tests" tab:

```javascript
// For Send OTP request
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("Response has message", function () {
    var jsonData = pm.response.json();
    pm.expect(jsonData.message).to.exist;
});
```

### Tip 3: Environment Setup
Create environments for different stages:
- Development: `http://localhost:3000`
- Staging: `https://staging.yourapp.com`
- Production: `https://api.yourapp.com`

### Tip 4: Pre-request Scripts
Auto-generate test data:

```javascript
// Generate random mobile number
pm.collectionVariables.set("mobile", "77" + Math.floor(Math.random() * 10000000));
```

---

## 🐛 Troubleshooting

### Issue: Connection Refused
**Solution:** Make sure server is running:
```bash
npm run start:dev
```

### Issue: Can't Find OTP
**Solution:** Check your terminal/console where the server is running. OTP is logged there.

### Issue: Token Invalid
**Solution:** 
1. Make sure you copied the full token
2. Include "Bearer " before the token
3. Token expires after 7 days - register again

### Issue: 409 Conflict (Mobile Already Registered)
**Solution:** Use a different mobile number or clear the database:
```bash
npx prisma migrate reset
```

---

## 📸 Visual Guide

### Step 1: Create Request
![Create Request](https://via.placeholder.com/800x400?text=Click+Add+Request)

### Step 2: Set Method and URL
```
Method: POST
URL: http://localhost:3000/auth/signup/mobile
```

### Step 3: Add Headers
```
Content-Type: application/json
```

### Step 4: Add Body
```json
{
  "mobile": "771234567",
  "termsAccepted": true
}
```

### Step 5: Send and Check Response
Look for 200 OK status and response body.

### Step 6: Check Console for OTP
Switch to your terminal to see the OTP code.

---

## 🎉 Success Checklist

- [ ] Server is running on http://localhost:3000
- [ ] Postman is installed and open
- [ ] Collection created
- [ ] Request 1: Send OTP - Working ✅
- [ ] OTP code visible in console ✅
- [ ] Request 2: Verify OTP - Working ✅
- [ ] Request 3: Set Password - Working ✅
- [ ] JWT token received ✅
- [ ] Request 4: Get Profile - Working ✅
- [ ] All validation tests passing ✅

---

## 📞 Need Help?

If you encounter issues:
1. Check server is running: `npm run start:dev`
2. Verify URL is correct: `http://localhost:3000`
3. Check request body format (must be valid JSON)
4. Look for OTP in server console
5. Ensure headers are set correctly

**Server Console Location:** The terminal where you ran `npm run start:dev`

---

## 🚀 You're Ready!

You now know how to:
- ✅ Send OTP requests
- ✅ Verify OTP codes
- ✅ Complete registration
- ✅ Use JWT tokens
- ✅ Test protected routes
- ✅ Handle errors

Start testing your API! 🎉
