# ARTHA Data Flow Documentation

**Purpose:** Complete data flow documentation from business events to financial reports  
**Owner:** Backend Team (Vinayak Tiwari)  
**Critical:** Understanding these flows is essential for maintaining financial integrity

---

## 🎯 CORE PRINCIPLE

```
Business Event → Ledger Entry (Source of Truth) → Financial Reports (Derived Truth)
```

**NEVER modify ledger directly. NEVER read reports from business tables.**

---

## 📄 INVOICE FLOW (Revenue Recognition)

### Complete Lifecycle

```
┌─────────────────────────────────────────────────────────────┐
│                    INVOICE LIFECYCLE                         │
└─────────────────────────────────────────────────────────────┘

Step 1: CREATE INVOICE (Draft State)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
API: POST /api/v1/invoices
Body: {
  invoiceDate: "2025-02-19",
  dueDate: "2025-03-19",
  customerName: "Acme Corp",
  customerEmail: "billing@acme.com",
  customerGSTIN: "27AABCU9603R1ZX",  // Optional (B2B)
  items: [{
    description: "Consulting Services",
    quantity: 40,
    unitPrice: "2000.00",
    amount: "80000.00",
    taxRate: 18
  }],
  subtotal: "80000.00",
  taxAmount: "14400.00",
  totalAmount: "94400.00"
}

Database Changes:
├─ Invoice.create({
│    status: 'draft',
│    invoiceNumber: 'INV-20250219-0001',  // Auto-generated
│    ...
│  })
└─ NO ledger impact (draft state)

Accounting Impact: NONE


Step 2: SEND INVOICE (Revenue Recognition)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
API: POST /api/v1/invoices/:id/send

Service: invoice.service.js → sendInvoice()

Transaction Flow:
1. Update Invoice Status
   ├─ Invoice.status = 'sent'
   └─ Invoice.save()

2. Create Journal Entry
   ├─ ledgerService.createJournalEntry({
   │    date: invoice.invoiceDate,
   │    description: "Invoice INV-20250219-0001 to Acme Corp",
   │    lines: [
   │      {
   │        account: "1100",  // Accounts Receivable
   │        debit: "94400.00",
   │        credit: "0.00",
   │        description: "Accounts Receivable"
   │      },
   │      {
   │        account: "4000",  // Revenue
   │        debit: "0.00",
   │        credit: "80000.00",
   │        description: "Sales Revenue"
   │      },
   │      {
   │        account: "2200",  // GST Payable
   │        debit: "0.00",
   │        credit: "14400.00",
   │        description: "GST Collected"
   │      }
   │    ],
   │    reference: "INV-20250219-0001",
   │    tags: ['invoice', 'INV-20250219-0001']
   │  })
   └─ Returns: JournalEntry (draft)

3. Post Journal Entry
   ├─ ledgerService.postJournalEntry(entryId, userId)
   ├─ Validates double-entry (debits = credits)
   ├─ Computes hash (HMAC-SHA256)
   ├─ Links to previous entry (prevHash)
   ├─ JournalEntry.status = 'posted'
   └─ Updates AccountBalance for all 3 accounts

4. Commit Transaction
   └─ All or nothing (MongoDB transaction)

Database State After:
├─ Invoice: { status: 'sent', ... }
├─ JournalEntry: { status: 'posted', hash: '...', ... }
└─ AccountBalance:
     ├─ Account 1100 (AR): +94400.00 (debit)
     ├─ Account 4000 (Revenue): +80000.00 (credit)
     └─ Account 2200 (GST): +14400.00 (credit)

Accounting Impact:
DR Accounts Receivable  94,400.00
  CR Revenue                      80,000.00
  CR GST Payable                  14,400.00


Step 3: RECORD PAYMENT (Cash Collection)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
API: POST /api/v1/invoices/:id/payment
Body: {
  amount: "94400.00",
  paymentMethod: "bank_transfer",
  paymentDate: "2025-02-25",
  reference: "TXN-12345"
}

Service: invoice.service.js → recordPayment()

Transaction Flow:
1. Validate Payment
   ├─ Check amount <= amountDue
   └─ Check invoice not cancelled

2. Create Journal Entry
   ├─ ledgerService.createJournalEntry({
   │    date: paymentDate,
   │    description: "Payment for INV-20250219-0001",
   │    lines: [
   │      {
   │        account: "1010",  // Cash/Bank
   │        debit: "94400.00",
   │        credit: "0.00",
   │        description: "Payment via bank_transfer"
   │      },
   │      {
   │        account: "1100",  // Accounts Receivable
   │        debit: "0.00",
   │        credit: "94400.00",
   │        description: "Reduce AR for Acme Corp"
   │      }
   │    ],
   │    reference: "INV-20250219-0001",
   │    tags: ['invoice-payment', 'INV-20250219-0001']
   │  })
   └─ Returns: JournalEntry (draft)

3. Post Journal Entry
   ├─ ledgerService.postJournalEntry(entryId, userId)
   └─ Updates AccountBalance

4. Update Invoice
   ├─ Invoice.payments.push({
   │    amount: "94400.00",
   │    paymentDate: "2025-02-25",
   │    paymentMethod: "bank_transfer",
   │    reference: "TXN-12345",
   │    journalEntryId: entryId
   │  })
   ├─ Invoice.amountPaid += 94400.00
   └─ Invoice.status = 'paid'  // Auto-calculated

5. Commit Transaction

Database State After:
├─ Invoice: { 
│    status: 'paid', 
│    amountPaid: '94400.00',
│    payments: [{ amount: '94400.00', ... }]
│  }
├─ JournalEntry: { status: 'posted', ... }
└─ AccountBalance:
     ├─ Account 1010 (Cash): +94400.00 (debit)
     └─ Account 1100 (AR): -94400.00 (credit)

Accounting Impact:
DR Cash/Bank            94,400.00
  CR Accounts Receivable          94,400.00


Step 4: REPORT GENERATION
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
API: GET /api/v1/reports/profit-loss?startDate=2025-02-01&endDate=2025-02-28

Service: financialReports.service.js → generateProfitLoss()

Data Source: JournalEntry (NEVER Invoice table)

Query Flow:
1. Fetch Posted Journal Entries
   ├─ JournalEntry.find({
   │    status: 'posted',
   │    date: { $gte: startDate, $lte: endDate }
   │  })
   └─ Populate account details

2. Filter Income/Expense Accounts
   ├─ For each entry.lines:
   │    If account.type === 'Income':
   │      revenue += (credit - debit)
   │    If account.type === 'Expense':
   │      expense += (debit - credit)
   └─ Group by account

3. Calculate Net Income
   └─ netIncome = totalRevenue - totalExpenses

Response:
{
  period: { startDate, endDate },
  income: {
    accounts: [
      { code: "4000", name: "Revenue", amount: "80000.00" }
    ],
    total: "80000.00"
  },
  expenses: {
    accounts: [],
    total: "0.00"
  },
  netIncome: "80000.00"
}

Balance Sheet Impact:
Assets:
  Cash/Bank (1010):           +94,400.00
  Accounts Receivable (1100):      0.00  (94400 - 94400)
Liabilities:
  GST Payable (2200):         +14,400.00
Equity:
  Retained Earnings:          +80,000.00  (Net Income)
```

---

## 💰 EXPENSE FLOW (Expense Recognition)

### Complete Lifecycle

```
┌─────────────────────────────────────────────────────────────┐
│                    EXPENSE LIFECYCLE                         │
└─────────────────────────────────────────────────────────────┘

Step 1: CREATE EXPENSE (Pending Approval)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
API: POST /api/v1/expenses
Body: {
  date: "2025-02-20",
  vendor: "Office Depot",
  description: "Office supplies",
  category: "supplies",
  amount: "5000.00",
  taxAmount: "900.00",
  totalAmount: "5900.00",
  paymentMethod: "credit_card"
}
Files: receipt.jpg (optional)

Database Changes:
├─ Expense.create({
│    status: 'pending',
│    expenseNumber: 'EXP-000001',  // Auto-generated
│    receipts: [{ filename, path, ... }],
│    submittedBy: userId,
│    ...
│  })
└─ NO ledger impact (pending approval)

Accounting Impact: NONE


Step 2: APPROVE EXPENSE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
API: POST /api/v1/expenses/:id/approve

Service: expense.service.js → approveExpense()

Database Changes:
├─ Expense.status = 'approved'
├─ Expense.approvedBy = userId
└─ Expense.approvedAt = Date.now()

Accounting Impact: NONE (not recorded yet)


Step 3: RECORD EXPENSE (Expense Recognition)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
API: POST /api/v1/expenses/:id/record

Service: expense.service.js → recordExpense()

Transaction Flow:
1. Validate Expense
   ├─ Check status === 'approved'
   └─ Get expense account (category mapping)

2. Category to Account Mapping
   ├─ supplies → 6300 (Office Supplies)
   ├─ travel → 6700 (Travel Expense)
   ├─ rent → 6100 (Rent Expense)
   └─ ... (see service for full mapping)

3. Create Journal Entry
   ├─ ledgerService.createJournalEntry({
   │    date: expense.date,
   │    description: "Expense: Office supplies - Office Depot",
   │    lines: [
   │      {
   │        account: "6300",  // Office Supplies Expense
   │        debit: "5900.00",
   │        credit: "0.00",
   │        description: "supplies expense"
   │      },
   │      {
   │        account: "1010",  // Cash/Bank
   │        debit: "0.00",
   │        credit: "5900.00",
   │        description: "Payment via credit_card"
   │      }
   │    ],
   │    reference: "EXP-000001",
   │    tags: ['expense', 'supplies']
   │  })
   └─ Returns: JournalEntry (draft)

4. Post Journal Entry
   ├─ ledgerService.postJournalEntry(entryId, userId)
   └─ Updates AccountBalance

5. Update Expense
   ├─ Expense.status = 'recorded'
   ├─ Expense.journalEntryId = entryId
   └─ Expense.account = accountId

6. Commit Transaction

Database State After:
├─ Expense: { 
│    status: 'recorded', 
│    journalEntryId: entryId,
│    account: '6300'
│  }
├─ JournalEntry: { status: 'posted', ... }
└─ AccountBalance:
     ├─ Account 6300 (Supplies): +5900.00 (debit)
     └─ Account 1010 (Cash): -5900.00 (credit)

Accounting Impact:
DR Office Supplies Expense  5,900.00
  CR Cash/Bank                        5,900.00


Step 4: REPORT GENERATION
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
API: GET /api/v1/reports/profit-loss

Data Source: JournalEntry (NEVER Expense table)

Query Flow:
1. Fetch Posted Journal Entries
2. Filter Expense Accounts (type === 'Expense')
3. Calculate: expense = debit - credit
4. Group by category

Response:
{
  expenses: {
    accounts: [
      { code: "6300", name: "Office Supplies", amount: "5900.00" }
    ],
    total: "5900.00"
  }
}

P&L Impact:
Revenue:    80,000.00
Expenses:    5,900.00
Net Income: 74,100.00
```

---

## 💼 TDS FLOW (Tax Deduction at Source)

### Complete Lifecycle

```
┌─────────────────────────────────────────────────────────────┐
│                      TDS LIFECYCLE                           │
└─────────────────────────────────────────────────────────────┘

Step 1: CREATE TDS ENTRY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
API: POST /api/v1/tds/entries
Body: {
  transactionDate: "2025-02-20",
  deductee: {
    name: "Professional Consultant",
    pan: "ABCDE1234F",
    address: "Mumbai"
  },
  section: "194J",  // Professional services
  nature: "Professional Fees",
  paymentAmount: "50000.00",
  tdsRate: 10
}

Service: tds.service.js → createTDSEntry()

Auto-Calculations:
├─ tdsAmount = paymentAmount × (tdsRate / 100)
│             = 50000 × 0.10 = 5000.00
├─ netPayable = paymentAmount - tdsAmount
│             = 50000 - 5000 = 45000.00
├─ quarter = derived from transactionDate
│           = Q4 (Jan-Mar)
└─ financialYear = derived from transactionDate
                 = FY2024-25

Database Changes:
├─ TDSEntry.create({
│    status: 'pending',
│    entryNumber: 'TDS-20250220-0001',
│    tdsAmount: '5000.00',
│    netPayable: '45000.00',
│    quarter: 'Q4',
│    financialYear: 'FY2024-25',
│    ...
│  })
└─ NO ledger impact (pending)

Accounting Impact: NONE


Step 2: RECORD TDS DEDUCTION
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
API: POST /api/v1/tds/entries/:id/deduct

Service: tds.service.js → recordTDSDeduction()

Transaction Flow:
1. Validate TDS Entry
   └─ Check status === 'pending'

2. Get/Create TDS Payable Account
   ├─ Find or create account 2300 (TDS Payable)
   └─ Type: Liability, normalBalance: credit

3. Create Journal Entry
   ├─ ledgerService.createJournalEntry({
   │    date: tdsEntry.transactionDate,
   │    description: "TDS 194J - Professional Consultant",
   │    lines: [
   │      {
   │        account: "6700",  // Professional Fees Expense
   │        debit: "50000.00",
   │        credit: "0.00",
   │        description: "Payment to Professional Consultant"
   │      },
   │      {
   │        account: "2300",  // TDS Payable
   │        debit: "0.00",
   │        credit: "5000.00",
   │        description: "TDS deducted @ 10%"
   │      },
   │      {
   │        account: "1010",  // Cash/Bank
   │        debit: "0.00",
   │        credit: "45000.00",
   │        description: "Net payment"
   │      }
   │    ],
   │    reference: "TDS-20250220-0001",
   │    tags: ['tds', '194J']
   │  })
   └─ Returns: JournalEntry (draft)

4. Post Journal Entry
   └─ ledgerService.postJournalEntry(entryId, userId)

5. Update TDS Entry
   ├─ TDSEntry.status = 'deducted'
   ├─ TDSEntry.journalEntryId = entryId
   ├─ TDSEntry.expenseAccount = '6700'
   └─ TDSEntry.tdsPayableAccount = '2300'

6. Commit Transaction

Database State After:
├─ TDSEntry: { status: 'deducted', journalEntryId: entryId }
├─ JournalEntry: { status: 'posted', ... }
└─ AccountBalance:
     ├─ Account 6700 (Professional Fees): +50000.00 (debit)
     ├─ Account 2300 (TDS Payable): +5000.00 (credit)
     └─ Account 1010 (Cash): -45000.00 (credit)

Accounting Impact:
DR Professional Fees Expense  50,000.00
  CR TDS Payable                         5,000.00
  CR Cash/Bank                          45,000.00


Step 3: RECORD CHALLAN (Government Payment)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
API: POST /api/v1/tds/entries/:id/challan
Body: {
  challanNumber: "CHAL-12345",
  challanDate: "2025-03-15",
  bankBSR: "0123456"
}

Service: tds.service.js → recordChallanDeposit()

Database Changes:
├─ TDSEntry.challanNumber = "CHAL-12345"
├─ TDSEntry.challanDate = "2025-03-15"
├─ TDSEntry.bankBSR = "0123456"
└─ TDSEntry.status = 'deposited'

Accounting Impact: NONE (already in ledger)


Step 4: FILE RETURN (Form 26Q)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
API: GET /api/v1/tds/form26q?quarter=Q4&financialYear=FY2024-25

Service: tds.service.js → generateForm26Q()

Data Source: TDSEntry (status: deducted/deposited)

Query Flow:
1. Fetch TDS Entries for quarter
2. Group by deductee PAN
3. Calculate totals per deductee
4. Format for government portal

Response:
{
  quarter: "Q4",
  financialYear: "FY2024-25",
  deductees: [{
    pan: "ABCDE1234F",
    name: "Professional Consultant",
    entries: [...],
    totalPayment: "50000.00",
    totalTDS: "5000.00"
  }],
  summary: {
    totalEntries: 1,
    totalDeductees: 1
  }
}

After Filing:
└─ TDSEntry.status = 'filed'
```

---

## 📊 REPORT GENERATION FLOW

### Balance Sheet

```
API: GET /api/v1/reports/balance-sheet?asOfDate=2025-02-28

Service: financialReports.service.js → generateBalanceSheet()

Data Source: JournalEntry (NEVER business tables)

Query Flow:
1. Fetch All Posted Entries up to asOfDate
   └─ JournalEntry.find({
        status: 'posted',
        date: { $lte: asOfDate }
      })

2. Calculate Account Balances
   For each entry.lines:
     accountBalances[account] += {
       debit: line.debit,
       credit: line.credit
     }

3. Calculate Net Balances by Type
   Assets:     balance = debit - credit
   Liabilities: balance = credit - debit
   Equity:     balance = credit - debit
   Income:     balance = credit - debit
   Expense:    balance = debit - credit

4. Calculate Net Income
   netIncome = totalIncome - totalExpenses

5. Add Net Income to Equity
   equity.push({
     code: '3900',
     name: 'Retained Earnings',
     amount: netIncome
   })

6. Verify Accounting Equation
   Assets = Liabilities + Equity
   (Must balance within 0.01 rounding)

Response:
{
  asOfDate: "2025-02-28",
  assets: {
    accounts: [
      { code: "1010", name: "Cash/Bank", amount: "88500.00" },
      { code: "1100", name: "Accounts Receivable", amount: "0.00" }
    ],
    total: "88500.00"
  },
  liabilities: {
    accounts: [
      { code: "2200", name: "GST Payable", amount: "14400.00" },
      { code: "2300", name: "TDS Payable", amount: "5000.00" }
    ],
    total: "19400.00"
  },
  equity: {
    accounts: [
      { code: "3900", name: "Retained Earnings", amount: "69100.00" }
    ],
    total: "69100.00"
  },
  totals: {
    assets: "88500.00",
    liabilitiesAndEquity: "88500.00",
    isBalanced: true,
    difference: "0.00"
  }
}
```

### Profit & Loss Statement

```
API: GET /api/v1/reports/profit-loss?startDate=2025-02-01&endDate=2025-02-28

Service: financialReports.service.js → generateProfitLoss()

Data Source: JournalEntry (Income/Expense accounts only)

Query Flow:
1. Fetch Posted Entries in Date Range
2. Filter Income/Expense Account Lines
3. Calculate Balances:
   Income:  balance = credit - debit
   Expense: balance = debit - credit
4. Calculate Net Income:
   netIncome = totalIncome - totalExpenses

Response:
{
  period: { startDate, endDate },
  income: {
    accounts: [
      { code: "4000", name: "Revenue", amount: "80000.00" }
    ],
    total: "80000.00"
  },
  expenses: {
    accounts: [
      { code: "6300", name: "Office Supplies", amount: "5900.00" },
      { code: "6700", name: "Professional Fees", amount: "50000.00" }
    ],
    total: "55900.00"
  },
  netIncome: "24100.00"
}
```

---

## 🔄 CRITICAL DATA INTEGRITY RULES

### Rule 1: Ledger is Source of Truth

```
✅ CORRECT:
Reports read from JournalEntry → AccountBalance

❌ WRONG:
Reports read from Invoice/Expense tables
```

### Rule 2: Double-Entry Always Balanced

```
✅ CORRECT:
Every journal entry: SUM(debits) = SUM(credits)

❌ WRONG:
Unbalanced entries (will be rejected)
```

### Rule 3: Posted Entries are Immutable

```
✅ CORRECT:
Void entry → Create reversing entry

❌ WRONG:
Modify posted entry directly
```

### Rule 4: Status Drives Accounting

```
Invoice:
  draft → No ledger impact
  sent → Create AR/Revenue entry
  paid → Create Cash/AR entry

Expense:
  pending → No ledger impact
  approved → No ledger impact
  recorded → Create Expense/Cash entry

TDS:
  pending → No ledger impact
  deducted → Create Expense/TDS/Cash entry
```

---

## 🚨 FAILURE SCENARIOS

### Scenario 1: Transaction Rollback

```
Problem: Journal entry posting fails

Flow:
1. Invoice.status = 'sent'
2. Create journal entry
3. Post journal entry → FAILS
4. MongoDB transaction rolls back
5. Invoice.status reverts to 'draft'

Result: No partial state, data integrity maintained
```

### Scenario 2: Hash Chain Break

```
Problem: Entry modified after posting

Detection:
1. verifyLedgerChain() runs
2. Recomputes hash for each entry
3. Detects mismatch
4. Returns error with position

Recovery:
1. Restore from backup
2. Re-verify integrity
3. Never modify posted entries
```

---

**Document Version:** 1.0  
**Last Updated:** February 2025  
**Maintainer:** Vinayak Tiwari (Backend Owner)
