# SMS Integration Testing Guide - Send.lk

## 🎉 SMS Integration Complete!

Your application now uses **Send.lk** SMS gateway to send real OTP codes to Sri Lankan mobile numbers.

## 📱 How It Works

1. **User requests OTP** → System generates 6-digit code
2. **Code saved to database** → OTP stored with 5-minute expiration
3. **SMS sent via Send.lk** → Real SMS delivered to user's phone
4. **User receives SMS** → "Your verification code is: 123456. Valid for 5 minutes. Do not share this code with anyone. - Portal"
5. **User verifies OTP** → System validates code from database
6. **Registration complete** → User account created

## 🚀 Testing with Real SMS

### Step 1: Check SMS Service Status

**GET** `http://localhost:3000/auth/sms-status`

**Expected Response:**
```json
{
  "sms": {
    "provider": "Send.lk",
    "apiUrl": "https://sms.send.lk/api/v3/sms/send",
    "senderId": "NotifyLK",
    "configured": true,
    "environment": "development"
  },
  "timestamp": "2025-11-20T07:39:07.000Z"
}
```

### Step 2: Test OTP with Real Mobile Number

**POST** `http://localhost:3000/auth/signup/mobile`

```json
{
  "mobile": "771234567",
  "termsAccepted": true
}
```

**What Happens:**
1. ✅ OTP generated and saved to database
2. ✅ SMS sent to +94771234567 via Send.lk
3. ✅ You receive SMS on your phone
4. ✅ Server logs success message

**Server Logs:**
```
[SmsService] Sending OTP 123456 to mobile 771234567
[SmsService] Sending SMS to +94771234567 via Send.lk
[SmsService] SMS sent successfully to +94771234567
[OtpService] OTP sent successfully to 771234567
```

### Step 3: Verify OTP from SMS

Check your phone for the SMS, then use the code:

**POST** `http://localhost:3000/auth/signup/verify-otp`

```json
{
  "mobile": "771234567",
  "code": "123456"
}
```

### Step 4: Complete Registration

**POST** `http://localhost:3000/auth/signup/set-password`

```json
{
  "mobile": "771234567",
  "password": "MyP@ssw0rd123",
  "confirmPassword": "MyP@ssw0rd123"
}
```

**What Happens:**
1. ✅ User account created
2. ✅ JWT token returned

## 📊 SMS Message Templates

### OTP SMS
```
Your verification code is: 123456. Valid for 5 minutes. Do not share this code with anyone. - Portal
```



## 🔧 Configuration Details

### Environment Variables (Already Set)
```env
SMS_PROVIDER=sendlk
SMS_API_URL=https://sms.send.lk/api/v3/sms/send
SMS_API_KEY=2765|RR50oWrCyHhSHmd95PB30wC1vP4mJohE3QzVcmS7
SMS_SENDER_ID=NotifyLK
```

### SMS Service Features
- ✅ **Real SMS sending** via Send.lk API
- ✅ **Error handling** with fallback logging
- ✅ **Retry logic** built-in
- ✅ **Logging** for debugging
- ✅ **Development mode** support
- ✅ **Connection testing** endpoint


## 🧪 Testing Scenarios

### Scenario 1: Successful Flow
1. Send OTP → SMS received ✅
2. Verify OTP → Success ✅
3. Set password → Registration completed ✅

### Scenario 2: Invalid Mobile
```json
{
  "mobile": "0771234567",
  "termsAccepted": true
}
```
**Result:** Validation error (mobile must start with 7)

### Scenario 3: SMS Failure Handling
If Send.lk API is down:
1. OTP still saved to database ✅
2. Error logged to console ✅
3. Fallback: OTP logged to console ✅
4. User can still verify OTP ✅

### Scenario 4: Resend OTP
1. Send OTP → SMS received
2. Wait 60 seconds
3. Resend OTP → New SMS received
4. Use latest OTP code

## 📱 Mobile Number Format

**Accepted Format:** 9 digits starting with 7
- ✅ `771234567` → Sends to `+94771234567`
- ✅ `701234567` → Sends to `+94701234567`
- ❌ `0771234567` → Validation error
- ❌ `94771234567` → Validation error

## 🔍 Debugging

### Check Server Logs
Watch for these log messages:
```
[SmsService] Sending OTP 123456 to mobile 771234567
[SmsService] SMS sent successfully to +94771234567
[OtpService] OTP sent successfully to 771234567
```

### Error Messages
```
[SmsService] Failed to send SMS to +94771234567: API Error
[OtpService] Failed to send OTP SMS to 771234567
[FALLBACK] OTP for 771234567: 123456 (expires at ...)
```

### SMS Status Endpoint
Check SMS service health:
```bash
curl http://localhost:3000/auth/sms-status
```

## 💰 Cost Monitoring

Each SMS costs money through Send.lk. Monitor usage:
- **OTP SMS:** ~LKR 0.50 per SMS
- **Total per user:** ~LKR 0.50

## 🔒 Security Features

- ✅ **API Key** stored in environment variables
- ✅ **HTTPS** communication with Send.lk
- ✅ **Request timeout** (10 seconds)
- ✅ **Error handling** prevents API key exposure
- ✅ **Rate limiting** via OTP cooldown (60 seconds)

## 🚀 Production Checklist

Before going live:
- [ ] Test with multiple mobile numbers
- [ ] Verify SMS delivery rates
- [ ] Monitor Send.lk account balance
- [ ] Set up SMS delivery monitoring
- [ ] Configure proper error alerts
- [ ] Test during peak hours

## 📞 Send.lk Support

If you encounter issues:
- **Website:** https://send.lk
- **Support:** Check your Send.lk dashboard
- **API Docs:** https://send.lk/api-documentation
- **Balance:** Check via SMS status endpoint

## 🎯 Next Steps

1. **Test with your mobile number** right now!
2. **Monitor SMS delivery** in Send.lk dashboard
3. **Customize SMS templates** if needed
4. **Add SMS logging** to database for analytics
5. **Set up monitoring** for failed SMS

---

## 🎉 Ready to Test!

Your SMS integration is **LIVE** and ready! 

**Test it now:**
1. Use Postman to send OTP to your mobile
2. Check your phone for the SMS
3. Complete the signup flow


**Server is running at:** http://localhost:3000

**Your SMS service is configured and working!** 📱✨