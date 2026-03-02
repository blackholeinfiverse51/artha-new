# ARTHA Integration Documentation

**Purpose:** Document all external system integrations  
**Audience:** Integration engineers and maintainers  
**Status:** Complete integration reference

---

## 🔌 INTEGRATION OVERVIEW

ARTHA communicates with external systems as an **ecosystem hub**. All integrations are designed to be:
- Discoverable (documented endpoints)
- Resilient (retry logic, error handling)
- Auditable (logged requests/responses)
- Secure (API key authentication)

---

## 🌐 EXTERNAL SYSTEMS

### 1. Workflow System
**Purpose:** Process automation based on financial events  
**Direction:** Bidirectional (ARTHA → Workflow, Workflow → ARTHA)  
**Protocol:** REST API with webhooks

### 2. InsightFlow
**Purpose:** Analytics and business intelligence  
**Direction:** Read-only (InsightFlow reads from ARTHA)  
**Protocol:** REST API

### 3. Bucket
**Purpose:** Document storage and archival  
**Direction:** Write (ARTHA → Bucket)  
**Protocol:** S3-compatible API

### 4. Core Platform
**Purpose:** Central business platform integration  
**Direction:** Bidirectional sync  
**Protocol:** REST API with event streaming

---

## 📡 INTEGRATION ENDPOINTS

### InsightFlow Integration

**File:** `backend/src/services/insightflow.service.js`  
**Controller:** `backend/src/controllers/insightflow.controller.js`  
**Routes:** `backend/src/routes/insightflow.routes.js`

#### Available Endpoints

**1. Query Financial Data**
```http
POST /api/v1/insightflow/query
Authorization: Bearer <token>
Content-Type: application/json

Request:
{
  "query": "Show revenue trends for last 6 months",
  "context": {
    "userId": "user-id",
    "sessionId": "session-id"
  }
}

Response:
{
  "success": true,
  "data": {
    "response": "Revenue analysis...",
    "charts": [...],
    "insights": [...]
  }
}
```

**2. Get Ledger Summary**
```http
GET /api/v1/insightflow/ledger-summary
Authorization: Bearer <token>

Response:
{
  "success": true,
  "data": {
    "assets": "500000.00",
    "liabilities": "200000.00",
    "equity": "300000.00",
    "income": "150000.00",
    "expenses": "50000.00"
  }
}
```

**3. Get Financial Metrics**
```http
GET /api/v1/insightflow/metrics?period=2025-02
Authorization: Bearer <token>

Response:
{
  "success": true,
  "data": {
    "revenue": "100000.00",
    "expenses": "30000.00",
    "netIncome": "70000.00",
    "profitMargin": "70%"
  }
}
```

#### Authentication
- Uses JWT tokens from ARTHA auth system
- Token must have 'admin' or 'accountant' role
- Token expiry: 15 minutes (refresh required)

#### Rate Limiting
- 100 requests per 15 minutes per IP
- 429 status code when exceeded
- Retry-After header provided

#### Error Handling
```javascript
{
  "success": false,
  "message": "Error description",
  "code": "ERROR_CODE"
}
```

Common error codes:
- `UNAUTHORIZED`: Invalid or expired token
- `FORBIDDEN`: Insufficient permissions
- `RATE_LIMIT_EXCEEDED`: Too many requests
- `INTERNAL_ERROR`: Server error

---

### Workflow Integration

**Purpose:** Trigger automated processes on financial events

#### Webhook Events

**1. Invoice Sent**
```http
POST <workflow-webhook-url>/invoice-sent
Content-Type: application/json

Payload:
{
  "event": "invoice.sent",
  "timestamp": "2025-02-19T10:30:00Z",
  "data": {
    "invoiceId": "inv-123",
    "invoiceNumber": "INV-20250219-0001",
    "customerName": "Acme Corp",
    "totalAmount": "106200.00",
    "dueDate": "2025-03-19"
  }
}
```

**2. Payment Received**
```http
POST <workflow-webhook-url>/payment-received
Content-Type: application/json

Payload:
{
  "event": "payment.received",
  "timestamp": "2025-02-19T11:00:00Z",
  "data": {
    "invoiceId": "inv-123",
    "paymentAmount": "106200.00",
    "paymentMethod": "bank_transfer",
    "reference": "TXN-12345"
  }
}
```

**3. Expense Approved**
```http
POST <workflow-webhook-url>/expense-approved
Content-Type: application/json

Payload:
{
  "event": "expense.approved",
  "timestamp": "2025-02-19T12:00:00Z",
  "data": {
    "expenseId": "exp-456",
    "expenseNumber": "EXP-000001",
    "vendor": "Office Depot",
    "totalAmount": "5900.00",
    "approvedBy": "admin@artha.local"
  }
}
```

#### Webhook Configuration

**Environment Variables:**
```bash
WORKFLOW_WEBHOOK_URL=https://workflow.example.com/webhooks
WORKFLOW_API_KEY=your-api-key
WORKFLOW_RETRY_ATTEMPTS=3
WORKFLOW_TIMEOUT=5000
```

**Retry Logic:**
- Exponential backoff: 1s, 2s, 4s
- Max 3 attempts
- Failed webhooks logged to database
- Manual retry endpoint available

**Security:**
- HMAC signature in X-Signature header
- Timestamp in X-Timestamp header
- Signature verification required

---

### Bucket Integration

**Purpose:** Store documents and exports

#### Upload Document
```http
POST /api/v1/bucket/upload
Authorization: Bearer <token>
Content-Type: multipart/form-data

Form Data:
- file: <binary>
- type: "invoice" | "expense" | "report"
- metadata: { ... }

Response:
{
  "success": true,
  "data": {
    "fileId": "file-123",
    "url": "https://bucket.example.com/files/file-123",
    "expiresAt": "2025-02-26T10:30:00Z"
  }
}
```

#### Download Document
```http
GET /api/v1/bucket/download/:fileId
Authorization: Bearer <token>

Response:
- Binary file stream
- Content-Type header set appropriately
- Content-Disposition: attachment
```

#### Configuration
```bash
BUCKET_ENDPOINT=https://bucket.example.com
BUCKET_ACCESS_KEY=your-access-key
BUCKET_SECRET_KEY=your-secret-key
BUCKET_REGION=us-east-1
BUCKET_NAME=artha-documents
```

---

### Core Platform Integration

**Purpose:** Sync financial state with central platform

#### Sync Financial Summary
```http
POST /api/v1/core/sync-summary
Authorization: Bearer <token>
Content-Type: application/json

Request:
{
  "period": "2025-02",
  "data": {
    "revenue": "100000.00",
    "expenses": "30000.00",
    "netIncome": "70000.00",
    "outstandingAR": "50000.00"
  }
}

Response:
{
  "success": true,
  "syncId": "sync-123",
  "timestamp": "2025-02-19T10:30:00Z"
}
```

#### Receive Business Events
```http
POST /api/v1/core/events
Authorization: Bearer <token>
Content-Type: application/json

Request:
{
  "event": "customer.created",
  "data": {
    "customerId": "cust-123",
    "name": "New Customer",
    "email": "customer@example.com",
    "gstin": "27AABCU9603R1ZX"
  }
}

Response:
{
  "success": true,
  "processed": true
}
```

---

## 🔐 INTEGRATION SECURITY

### API Key Management

**Storage:**
- Environment variables (never in code)
- Encrypted at rest
- Rotated quarterly

**Format:**
```bash
INTEGRATION_API_KEY=artha_live_1234567890abcdef
```

### Request Signing

**HMAC Signature:**
```javascript
const signature = crypto
  .createHmac('sha256', API_SECRET)
  .update(timestamp + method + path + body)
  .digest('hex');

headers['X-Signature'] = signature;
headers['X-Timestamp'] = timestamp;
```

**Verification:**
```javascript
function verifySignature(req) {
  const signature = req.headers['x-signature'];
  const timestamp = req.headers['x-timestamp'];
  
  // Check timestamp (prevent replay attacks)
  if (Date.now() - timestamp > 300000) { // 5 minutes
    return false;
  }
  
  // Recompute signature
  const expected = crypto
    .createHmac('sha256', API_SECRET)
    .update(timestamp + req.method + req.path + req.body)
    .digest('hex');
  
  return signature === expected;
}
```

### IP Whitelisting

**Configuration:**
```bash
ALLOWED_IPS=192.168.1.100,10.0.0.50
```

**Middleware:**
```javascript
function ipWhitelist(req, res, next) {
  const clientIP = req.ip;
  const allowedIPs = process.env.ALLOWED_IPS.split(',');
  
  if (!allowedIPs.includes(clientIP)) {
    return res.status(403).json({
      success: false,
      message: 'IP not whitelisted'
    });
  }
  
  next();
}
```

---

## 🔄 INTEGRATION PATTERNS

### Retry Logic

**Exponential Backoff:**
```javascript
async function callExternalAPI(url, data, maxRetries = 3) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await axios.post(url, data, {
        timeout: 5000
      });
      return response.data;
    } catch (error) {
      if (attempt === maxRetries - 1) {
        throw error;
      }
      
      const delay = Math.pow(2, attempt) * 1000; // 1s, 2s, 4s
      await sleep(delay);
    }
  }
}
```

### Circuit Breaker

**Pattern:**
```javascript
class CircuitBreaker {
  constructor(threshold = 5, timeout = 60000) {
    this.failureCount = 0;
    this.threshold = threshold;
    this.timeout = timeout;
    this.state = 'CLOSED'; // CLOSED, OPEN, HALF_OPEN
    this.nextAttempt = Date.now();
  }
  
  async call(fn) {
    if (this.state === 'OPEN') {
      if (Date.now() < this.nextAttempt) {
        throw new Error('Circuit breaker is OPEN');
      }
      this.state = 'HALF_OPEN';
    }
    
    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }
  
  onSuccess() {
    this.failureCount = 0;
    this.state = 'CLOSED';
  }
  
  onFailure() {
    this.failureCount++;
    if (this.failureCount >= this.threshold) {
      this.state = 'OPEN';
      this.nextAttempt = Date.now() + this.timeout;
    }
  }
}
```

### Request Logging

**Log Format:**
```javascript
{
  "timestamp": "2025-02-19T10:30:00Z",
  "integration": "workflow",
  "method": "POST",
  "endpoint": "/webhooks/invoice-sent",
  "requestId": "req-123",
  "duration": 250,
  "status": 200,
  "error": null
}
```

**Implementation:**
```javascript
async function logIntegrationRequest(integration, method, endpoint, fn) {
  const startTime = Date.now();
  const requestId = generateRequestId();
  
  try {
    const result = await fn();
    
    logger.info('Integration request', {
      timestamp: new Date().toISOString(),
      integration,
      method,
      endpoint,
      requestId,
      duration: Date.now() - startTime,
      status: 200,
      error: null
    });
    
    return result;
  } catch (error) {
    logger.error('Integration request failed', {
      timestamp: new Date().toISOString(),
      integration,
      method,
      endpoint,
      requestId,
      duration: Date.now() - startTime,
      status: error.response?.status || 500,
      error: error.message
    });
    
    throw error;
  }
}
```

---

## 🧪 INTEGRATION TESTING

### Mock External Services

**Development Environment:**
```javascript
// backend/tests/mocks/workflow.mock.js
export const mockWorkflowWebhook = (req, res) => {
  console.log('Mock webhook received:', req.body);
  res.status(200).json({ success: true });
};

// Start mock server
const mockServer = express();
mockServer.post('/webhooks/*', mockWorkflowWebhook);
mockServer.listen(3001);
```

### Integration Test Suite

**Test File:** `backend/tests/integration.test.js`

```javascript
describe('Workflow Integration', () => {
  it('should send webhook on invoice sent', async () => {
    // Create invoice
    const invoice = await createTestInvoice();
    
    // Send invoice
    await sendInvoice(invoice._id);
    
    // Verify webhook called
    expect(mockWebhookCalled).toBe(true);
    expect(mockWebhookPayload.event).toBe('invoice.sent');
  });
  
  it('should retry on webhook failure', async () => {
    // Setup mock to fail twice
    mockWebhookFailCount = 2;
    
    // Send invoice
    await sendInvoice(invoice._id);
    
    // Verify retries
    expect(mockWebhookCallCount).toBe(3);
  });
});
```

---

## 📊 INTEGRATION MONITORING

### Health Checks

**Endpoint:**
```http
GET /api/v1/integrations/health
Authorization: Bearer <token>

Response:
{
  "success": true,
  "integrations": {
    "workflow": {
      "status": "healthy",
      "lastCheck": "2025-02-19T10:30:00Z",
      "responseTime": 150
    },
    "insightflow": {
      "status": "healthy",
      "lastCheck": "2025-02-19T10:30:00Z",
      "responseTime": 200
    },
    "bucket": {
      "status": "degraded",
      "lastCheck": "2025-02-19T10:30:00Z",
      "responseTime": 3000,
      "error": "Slow response"
    },
    "core": {
      "status": "down",
      "lastCheck": "2025-02-19T10:25:00Z",
      "error": "Connection timeout"
    }
  }
}
```

### Metrics

**Track:**
- Request count per integration
- Success/failure rate
- Average response time
- Error types and frequency

**Dashboard:**
```
Workflow Integration
├─ Requests: 1,234
├─ Success Rate: 99.2%
├─ Avg Response: 250ms
└─ Last Error: 2 hours ago

InsightFlow Integration
├─ Requests: 567
├─ Success Rate: 100%
├─ Avg Response: 180ms
└─ Last Error: Never
```

---

## 🚨 TROUBLESHOOTING

### Common Issues

**1. Webhook Not Received**
```
Symptom: External system not receiving events
Diagnosis:
  - Check WORKFLOW_WEBHOOK_URL in .env
  - Verify network connectivity
  - Check webhook logs
  - Test with curl
Solution:
  - Verify URL is correct
  - Check firewall rules
  - Review retry logs
  - Manual retry if needed
```

**2. Authentication Failures**
```
Symptom: 401 Unauthorized from external API
Diagnosis:
  - Check API key in .env
  - Verify token not expired
  - Check signature calculation
Solution:
  - Rotate API key
  - Update environment variables
  - Restart application
```

**3. Timeout Errors**
```
Symptom: Integration requests timing out
Diagnosis:
  - Check external service health
  - Review timeout configuration
  - Check network latency
Solution:
  - Increase timeout value
  - Implement circuit breaker
  - Contact external service team
```

---

## 📝 INTEGRATION CHECKLIST

### Adding New Integration

- [ ] Document integration purpose
- [ ] Define API endpoints
- [ ] Implement authentication
- [ ] Add retry logic
- [ ] Implement circuit breaker
- [ ] Add request logging
- [ ] Create mock for testing
- [ ] Write integration tests
- [ ] Add health check
- [ ] Update this documentation
- [ ] Configure monitoring
- [ ] Test in staging
- [ ] Deploy to production

---

**Document Version:** 1.0  
**Last Updated:** February 2025  
**Maintained By:** Integration Team
