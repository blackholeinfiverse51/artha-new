# ARTHA Integration Points Documentation

**Purpose:** Complete documentation of all external integration points  
**Owner:** Akash (Integration Engineer)  
**Status:** Production Ready v0.1

---

## 🎯 INTEGRATION OVERVIEW

ARTHA integrates with 4 external systems:
1. **InsightFlow** - Analytics and AI-powered insights
2. **Workflow** - Business process automation
3. **Bucket** - Document storage and management
4. **Core Platform** - Central authentication and data hub

---

## 📊 INSIGHTFLOW INTEGRATION

### **Status:** ✅ IMPLEMENTED

### **Purpose:**
Provides AI-powered financial insights and analytics by querying ARTHA's ledger data.

### **Implementation:**
- **Service:** `backend/src/services/insightflow.service.js`
- **Controller:** `backend/src/controllers/insightflow.controller.js`
- **Routes:** `backend/src/routes/insightflow.routes.js`
- **Model:** `backend/src/models/RLExperience.js`

### **API Endpoints:**

#### 1. Query Financial Data
```http
POST /api/v1/insightflow/query
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json

{
  "query": "What was my revenue last month?",
  "context": {
    "userId": "user_id",
    "dateRange": {
      "start": "2025-01-01",
      "end": "2025-01-31"
    }
  }
}

Response:
{
  "success": true,
  "data": {
    "answer": "Your revenue last month was ₹80,000",
    "insights": [...],
    "visualizations": [...]
  }
}
```

#### 2. Get Ledger Summary
```http
GET /api/v1/insightflow/ledger-summary
Authorization: Bearer <JWT_TOKEN>

Response:
{
  "success": true,
  "data": {
    "totalEntries": 150,
    "assets": "500000.00",
    "liabilities": "200000.00",
    "equity": "300000.00",
    "income": "800000.00",
    "expenses": "500000.00"
  }
}
```

#### 3. Get Financial Insights
```http
GET /api/v1/insightflow/insights?period=monthly
Authorization: Bearer <JWT_TOKEN>

Response:
{
  "success": true,
  "data": {
    "trends": [...],
    "anomalies": [...],
    "recommendations": [...]
  }
}
```

### **Authentication:**
- Uses same JWT tokens as main ARTHA API
- Role-based access: admin, accountant, viewer
- Rate limiting: 100 requests/15min

### **Data Access:**
- **Read-only** access to ledger data
- No write permissions
- Queries JournalEntry, Invoice, Expense collections
- Respects user permissions

### **Error Handling:**
```javascript
// Common errors
401 - Unauthorized (invalid/expired token)
403 - Forbidden (insufficient permissions)
429 - Too Many Requests (rate limit exceeded)
500 - Internal Server Error
```

### **Integration Flow:**
```
InsightFlow → ARTHA API → Ledger Service → MongoDB
                ↓
         Financial Data
                ↓
         AI Processing
                ↓
         Insights Response
```

### **Configuration:**
```env
# .env
INSIGHTFLOW_ENABLED=true
INSIGHTFLOW_API_KEY=<optional_api_key>
```

### **Testing:**
```bash
# Test InsightFlow integration
npm run verify:insightflow

# Manual test
curl -X POST http://localhost:5000/api/v1/insightflow/query \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"query": "Show me revenue trends"}'
```

---

## 🔄 WORKFLOW INTEGRATION

### **Status:** ⚠️ PARTIALLY IMPLEMENTED

### **Purpose:**
Automates business processes like invoice approval, expense workflows, and payment reminders.

### **Current Implementation:**
- Expense approval workflow (3-step: pending → approved → recorded)
- Invoice status transitions (draft → sent → paid)
- Manual triggers only (no automation yet)

### **Planned Features:**
- Automatic invoice reminders
- Scheduled report generation
- Approval notifications
- Payment follow-ups

### **API Endpoints (Planned):**

#### 1. Trigger Workflow
```http
POST /api/v1/workflow/trigger
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json

{
  "workflowType": "invoice_reminder",
  "entityId": "invoice_id",
  "parameters": {
    "reminderDays": 7
  }
}
```

#### 2. Get Workflow Status
```http
GET /api/v1/workflow/status/:workflowId
Authorization: Bearer <JWT_TOKEN>
```

### **Webhook Configuration (Planned):**
```javascript
// Workflow will call these webhooks
POST /api/v1/webhooks/workflow
{
  "event": "approval_required",
  "entityType": "expense",
  "entityId": "exp_123",
  "data": {...}
}
```

### **Integration Points:**
- Invoice service: Send reminders on due date
- Expense service: Notify approvers
- Report service: Schedule generation
- Email service: Send notifications

### **Current Workaround:**
Manual workflow execution through UI:
- Expenses: Approval page (`/expenses/approval`)
- Invoices: Manual status updates
- Reports: Manual generation

### **Implementation Needed:**
1. Create `backend/src/services/workflow.service.js`
2. Add webhook endpoints
3. Implement event triggers
4. Add notification system
5. Create scheduled jobs

---

## 📦 BUCKET INTEGRATION

### **Status:** ⚠️ PARTIALLY IMPLEMENTED

### **Purpose:**
Centralized document storage for receipts, invoices, and financial documents.

### **Current Implementation:**
- Local file storage in `backend/uploads/receipts/`
- Multer middleware for file uploads
- Basic file serving via Express static

### **File Upload:**
```http
POST /api/v1/expenses/ocr
Authorization: Bearer <JWT_TOKEN>
Content-Type: multipart/form-data

Form Data:
- receipt: <file>

Response:
{
  "success": true,
  "data": {
    "filename": "receipt_123.jpg",
    "path": "/uploads/receipts/receipt_123.jpg",
    "ocrData": {...}
  }
}
```

### **Current Storage Structure:**
```
backend/uploads/
├── receipts/
│   ├── receipt_20250219_001.jpg
│   ├── receipt_20250219_002.pdf
│   └── ...
└── invoices/ (planned)
```

### **Limitations:**
- Files stored on server disk (not scalable)
- No redundancy or backup
- No CDN for fast delivery
- Limited to single server

### **Bucket Integration (Planned):**

#### Configuration:
```env
# .env
BUCKET_ENABLED=true
BUCKET_ENDPOINT=https://bucket.example.com
BUCKET_ACCESS_KEY=<access_key>
BUCKET_SECRET_KEY=<secret_key>
BUCKET_NAME=artha-documents
```

#### Upload to Bucket:
```javascript
// Planned implementation
import { BucketClient } from '@bucket/sdk';

const bucket = new BucketClient({
  endpoint: process.env.BUCKET_ENDPOINT,
  accessKey: process.env.BUCKET_ACCESS_KEY,
  secretKey: process.env.BUCKET_SECRET_KEY
});

// Upload file
const result = await bucket.upload({
  bucket: 'artha-documents',
  key: `receipts/${filename}`,
  file: fileBuffer,
  metadata: {
    expenseId: expense._id,
    uploadedBy: userId,
    uploadedAt: new Date()
  }
});
```

### **Migration Path:**
1. Install Bucket SDK: `npm install @bucket/sdk`
2. Create `backend/src/services/bucket.service.js`
3. Update upload middleware
4. Migrate existing files
5. Update file URLs in database

### **Current Workaround:**
- Use local storage for development
- Manual backup of uploads directory
- Serve files via Express static middleware

---

## 🏢 CORE PLATFORM INTEGRATION

### **Status:** ❌ NOT IMPLEMENTED

### **Purpose:**
Central authentication hub and data synchronization across all BHIV products.

### **Planned Features:**
- Single Sign-On (SSO)
- Centralized user management
- Cross-product data sharing
- Unified billing
- Company-wide settings

### **Integration Architecture (Planned):**
```
Core Platform (Central Hub)
    ↓
    ├── ARTHA (Accounting)
    ├── Workflow (Automation)
    ├── InsightFlow (Analytics)
    └── Other Products
```

### **SSO Flow (Planned):**
```
1. User logs in to Core Platform
2. Core generates SSO token
3. User redirected to ARTHA with token
4. ARTHA validates token with Core
5. ARTHA creates local session
6. User accesses ARTHA features
```

### **API Endpoints (Planned):**

#### 1. Validate SSO Token
```http
POST /api/v1/auth/sso/validate
Content-Type: application/json

{
  "ssoToken": "<token_from_core>",
  "platform": "core"
}

Response:
{
  "success": true,
  "data": {
    "user": {...},
    "arthaToken": "<jwt_token>",
    "expiresIn": 900
  }
}
```

#### 2. Sync User Data
```http
POST /api/v1/core/sync/user
Authorization: Bearer <CORE_API_KEY>
Content-Type: application/json

{
  "userId": "core_user_id",
  "userData": {...}
}
```

#### 3. Sync Company Settings
```http
POST /api/v1/core/sync/company
Authorization: Bearer <CORE_API_KEY>
Content-Type: application/json

{
  "companyId": "core_company_id",
  "settings": {...}
}
```

### **Data Synchronization:**
- User profiles
- Company settings
- Permissions and roles
- Billing information
- Usage analytics

### **Current Workaround:**
- Standalone authentication (JWT)
- Manual user management
- No cross-product integration
- Independent billing

### **Implementation Needed:**
1. Create `backend/src/services/core.service.js`
2. Add SSO endpoints
3. Implement token validation
4. Add data sync webhooks
5. Update authentication middleware

---

## 🔐 AUTHENTICATION & AUTHORIZATION

### **Current Implementation:**
All integrations use ARTHA's JWT authentication:

```javascript
// Request headers
Authorization: Bearer <jwt_token>
Content-Type: application/json
```

### **Token Structure:**
```javascript
{
  "userId": "user_id",
  "email": "user@example.com",
  "role": "admin|accountant|viewer",
  "iat": 1234567890,
  "exp": 1234568790
}
```

### **Role Permissions:**
- **admin:** Full access to all integrations
- **accountant:** Read/write financial data
- **viewer:** Read-only access

### **Rate Limiting:**
- General endpoints: 100 requests/15min
- Auth endpoints: 10 requests/15min
- Integration endpoints: 100 requests/15min

---

## 🔔 WEBHOOKS (PLANNED)

### **Outgoing Webhooks:**
ARTHA will send webhooks to external systems on these events:

#### Invoice Events:
```javascript
POST <webhook_url>
{
  "event": "invoice.sent",
  "timestamp": "2025-02-19T10:00:00Z",
  "data": {
    "invoiceId": "inv_123",
    "invoiceNumber": "INV-20250219-0001",
    "customerName": "Acme Corp",
    "totalAmount": "94400.00",
    "dueDate": "2025-03-19"
  }
}
```

Events:
- `invoice.created`
- `invoice.sent`
- `invoice.paid`
- `invoice.overdue`
- `invoice.cancelled`

#### Expense Events:
- `expense.submitted`
- `expense.approved`
- `expense.rejected`
- `expense.recorded`

#### Ledger Events:
- `journal_entry.posted`
- `ledger.integrity_check_failed`

### **Incoming Webhooks:**
ARTHA will receive webhooks from external systems:

```http
POST /api/v1/webhooks/:source
Authorization: Bearer <WEBHOOK_SECRET>
Content-Type: application/json

{
  "event": "workflow.completed",
  "data": {...}
}
```

### **Webhook Security:**
- HMAC signature verification
- Timestamp validation (5-minute window)
- IP whitelisting (optional)
- Retry mechanism (3 attempts)

---

## 📡 API RATE LIMITS

### **Per Integration:**
| Integration | Rate Limit | Burst | Window |
|------------|-----------|-------|--------|
| InsightFlow | 100 req | 120 | 15 min |
| Workflow | 50 req | 60 | 15 min |
| Bucket | 200 req | 250 | 15 min |
| Core | 100 req | 120 | 15 min |

### **Rate Limit Headers:**
```http
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1234567890
```

### **Rate Limit Exceeded:**
```http
HTTP/1.1 429 Too Many Requests
Retry-After: 900

{
  "success": false,
  "message": "Rate limit exceeded",
  "retryAfter": 900
}
```

---

## 🧪 TESTING INTEGRATIONS

### **InsightFlow:**
```bash
# Run integration tests
npm run test:insightflow

# Manual verification
npm run verify:insightflow
```

### **Workflow:**
```bash
# Test expense workflow
npm run test:expense

# Manual workflow test
node backend/scripts/test-workflow.js
```

### **Bucket:**
```bash
# Test file upload
npm run test:upload

# Manual upload test
curl -X POST http://localhost:5000/api/v1/expenses/ocr \
  -H "Authorization: Bearer <token>" \
  -F "receipt=@test-receipt.jpg"
```

### **Integration Test Suite:**
```bash
# Run all integration tests
npm run test:integration

# Specific integration
npm run test:integration -- --grep "InsightFlow"
```

---

## 🐛 TROUBLESHOOTING

### **InsightFlow Not Responding:**
1. Check JWT token validity
2. Verify rate limits not exceeded
3. Check backend logs: `backend/logs/error.log`
4. Verify InsightFlow service is running
5. Test with curl command

### **File Upload Failing:**
1. Check uploads directory permissions
2. Verify file size < 10MB
3. Check disk space
4. Verify multer middleware configured
5. Check file type allowed

### **Webhook Not Received:**
1. Verify webhook URL accessible
2. Check HMAC signature
3. Verify timestamp within window
4. Check firewall rules
5. Review webhook logs

---

## 📊 MONITORING

### **Integration Health:**
```http
GET /api/v1/health/integrations
Authorization: Bearer <JWT_TOKEN>

Response:
{
  "success": true,
  "data": {
    "insightflow": {
      "status": "healthy",
      "lastCheck": "2025-02-19T10:00:00Z",
      "responseTime": 150
    },
    "workflow": {
      "status": "not_configured",
      "lastCheck": null
    },
    "bucket": {
      "status": "healthy",
      "lastCheck": "2025-02-19T10:00:00Z",
      "storageUsed": "1.2GB"
    },
    "core": {
      "status": "not_configured",
      "lastCheck": null
    }
  }
}
```

### **Metrics to Monitor:**
- Request count per integration
- Response times
- Error rates
- Rate limit hits
- Webhook delivery success rate

---

## 🔮 FUTURE ENHANCEMENTS

### **Planned Integrations:**
1. **Payment Gateways:** Razorpay, Stripe
2. **Email Service:** SendGrid, AWS SES
3. **SMS Service:** Twilio
4. **Banking APIs:** Bank statement import
5. **E-Invoice:** Government e-invoice system

### **Planned Features:**
1. Real-time data sync
2. Bi-directional webhooks
3. GraphQL API
4. WebSocket support
5. API versioning

---

## 📞 SUPPORT

### **Integration Issues:**
- **Akash** (Integration Engineer) - Primary contact
- **Vinayak** (Backend Owner) - API issues
- **Nikhil** (Frontend Owner) - UI integration issues

### **Escalation:**
1. Check this documentation
2. Review integration logs
3. Test with curl/Postman
4. Contact integration engineer
5. Escalate to backend owner

---

**Document Version:** 1.0  
**Last Updated:** February 2025  
**Owner:** Akash (Integration Engineer)  
**Status:** Production Ready
