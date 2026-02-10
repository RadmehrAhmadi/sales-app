// Persian Sales & Invoice System - Main Application

class SalesApp {
    constructor() {
        this.db = null;
        this.currentInvoiceItems = [];
        this.qrScanner = null;
        this.chart = null;
        this.init();
    }

    async init() {
        await this.initDB();
        this.setupEventListeners();
        await this.loadDashboard();
        await this.loadProducts();
        await this.loadInvoices();
        this.setupServiceWorker();
    }

    // ==================== IndexedDB Setup ====================
    async initDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open('SalesDB', 1);

            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                this.db = request.result;
                resolve();
            };

            request.onupgradeneeded = (event) => {
                const db = event.target.result;

                if (!db.objectStoreNames.contains('products')) {
                    db.createObjectStore('products', { keyPath: 'code' });
                }

                if (!db.objectStoreNames.contains('invoices')) {
                    const invoiceStore = db.createObjectStore('invoices', { keyPath: 'id', autoIncrement: true });
                    invoiceStore.createIndex('date', 'date', { unique: false });
                }
            };
        });
    }

    // ==================== Database Operations ====================
    async addProduct(product) {
        const transaction = this.db.transaction(['products'], 'readwrite');
        const store = transaction.objectStore('products');
        return new Promise((resolve, reject) => {
            const request = store.add(product);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async updateProduct(product) {
        const transaction = this.db.transaction(['products'], 'readwrite');
        const store = transaction.objectStore('products');
        return new Promise((resolve, reject) => {
            const request = store.put(product);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async deleteProduct(code) {
        const transaction = this.db.transaction(['products'], 'readwrite');
        const store = transaction.objectStore('products');
        return new Promise((resolve, reject) => {
            const request = store.delete(code);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async getAllProducts() {
        const transaction = this.db.transaction(['products'], 'readonly');
        const store = transaction.objectStore('products');
        return new Promise((resolve, reject) => {
            const request = store.getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async getProduct(code) {
        const transaction = this.db.transaction(['products'], 'readonly');
        const store = transaction.objectStore('products');
        return new Promise((resolve, reject) => {
            const request = store.get(code);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async addInvoice(invoice) {
        const transaction = this.db.transaction(['invoices'], 'readwrite');
        const store = transaction.objectStore('invoices');
        return new Promise((resolve, reject) => {
            const request = store.add(invoice);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async updateInvoice(invoice) {
        const transaction = this.db.transaction(['invoices'], 'readwrite');
        const store = transaction.objectStore('invoices');
        return new Promise((resolve, reject) => {
            const request = store.put(invoice);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async deleteInvoice(id) {
        const transaction = this.db.transaction(['invoices'], 'readwrite');
        const store = transaction.objectStore('invoices');
        return new Promise((resolve, reject) => {
            const request = store.delete(id);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async getAllInvoices() {
        const transaction = this.db.transaction(['invoices'], 'readonly');
        const store = transaction.objectStore('invoices');
        return new Promise((resolve, reject) => {
            const request = store.getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    // ==================== Event Listeners ====================
    setupEventListeners() {
        // Tab navigation
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const tabId = btn.dataset.tab;
                this.switchTab(tabId);
            });
        });

        // Set today's date for invoice
        const today = new Date().toISOString().split('T')[0];
        document.getElementById('invoiceDate').value = today;
        document.getElementById('reportDate').value = today;
    }

    switchTab(tabId) {
        // Update tab buttons
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.tab === tabId) {
                btn.classList.add('active');
            }
        });

        // Update tab content
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.remove('active');
        });
        document.getElementById(tabId).classList.add('active');

        // Reload data if needed
        if (tabId === 'dashboard') {
            this.loadDashboard();
        } else if (tabId === 'products') {
            this.loadProducts();
        } else if (tabId === 'invoices') {
            this.loadInvoices();
        } else if (tabId === 'reports') {
            this.generateDailyReport();
        }
    }

    // ==================== Dashboard ====================
    async loadDashboard() {
        const products = await this.getAllProducts();
        const invoices = await this.getAllInvoices();

        const today = new Date().toISOString().split('T')[0];
        const currentMonth = today.substring(0, 7);

        const todayInvoices = invoices.filter(inv => inv.date === today);
        const monthInvoices = invoices.filter(inv => inv.date.startsWith(currentMonth));

        const todaySales = todayInvoices.reduce((sum, inv) => sum + inv.total, 0);
        const monthSales = monthInvoices.reduce((sum, inv) => sum + inv.total, 0);

        document.getElementById('todaySales').textContent = this.formatCurrency(todaySales);
        document.getElementById('todayInvoices').textContent = this.toPersianNumber(todayInvoices.length);
        document.getElementById('monthSales').textContent = this.formatCurrency(monthSales);
        document.getElementById('monthInvoices').textContent = this.toPersianNumber(monthInvoices.length);
        document.getElementById('productCount').textContent = this.toPersianNumber(products.length);

        this.renderSalesChart(invoices);
    }

    renderSalesChart(invoices) {
        const canvas = document.getElementById('salesChart');
        const ctx = canvas.getContext('2d');

        // Get last 7 days data
        const last7Days = [];
        const salesData = [];
        const persianDays = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];

        for (let i = 6; i >= 0; i--) {
            const date = new Date();
            date.setDate(date.getDate() - i);
            const dateStr = date.toISOString().split('T')[0];
            last7Days.push(dateStr);

            const dayInvoices = invoices.filter(inv => inv.date === dateStr);
            const daySales = dayInvoices.reduce((sum, inv) => sum + inv.total, 0);
            salesData.push(daySales);
        }

        const labels = last7Days.map((_, index) => {
            const date = new Date();
            date.setDate(date.getDate() - (6 - index));
            return persianDays[date.getDay()];
        });

        if (this.chart) {
            this.chart.destroy();
        }

        this.chart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'فروش روزانه (تومان)',
                    data: salesData,
                    backgroundColor: 'rgba(13, 110, 253, 0.7)',
                    borderColor: 'rgba(13, 110, 253, 1)',
                    borderWidth: 2,
                    borderRadius: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: {
                        display: false
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            callback: function(value) {
                                return value.toLocaleString('fa-IR');
                            }
                        }
                    },
                    x: {
                        ticks: {
                            font: {
                                family: 'Vazirmatn'
                            }
                        }
                    }
                }
            }
        });
    }

    // ==================== Products ====================
    async loadProducts() {
        const products = await this.getAllProducts();
        const tbody = document.getElementById('productsTableBody');
        tbody.innerHTML = '';

        products.forEach(product => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td class="persian-num">${this.toPersianNumber(product.code)}</td>
                <td>${product.name}</td>
                <td class="persian-num">${this.formatCurrency(product.price)}</td>
                <td>
                    <button class="btn btn-warning btn-sm" onclick="app.editProduct('${product.code}')">ویرایش</button>
                    <button class="btn btn-danger btn-sm" onclick="app.confirmDeleteProduct('${product.code}')">حذف</button>
                </td>
            `;
            tbody.appendChild(row);
        });

        // Update product select in invoice modal
        this.updateProductSelect();
    }

    async updateProductSelect() {
        const products = await this.getAllProducts();
        const select = document.getElementById('selectProduct');
        select.innerHTML = '<option value="">-- انتخاب کنید --</option>';

        products.forEach(product => {
            const option = document.createElement('option');
            option.value = product.code;
            option.textContent = `${product.name} (${this.formatCurrency(product.price)})`;
            select.appendChild(option);
        });
    }

    async saveProduct(event) {
        event.preventDefault();

        const code = document.getElementById('productCode').value;
        const name = document.getElementById('productName').value;
        const price = parseFloat(document.getElementById('productPrice').value);
        const editCode = document.getElementById('editProductCode').value;

        const product = { code, name, price };

        try {
            if (editCode && editCode !== code) {
                // Delete old and add new if code changed
                await this.deleteProduct(editCode);
                await this.addProduct(product);
            } else if (editCode) {
                await this.updateProduct(product);
            } else {
                await this.addProduct(product);
            }

            this.showAlert('success', 'کالا با موفقیت ذخیره شد');
            closeModal('productModal');
            this.loadProducts();
            this.loadDashboard();
        } catch (error) {
            this.showAlert('danger', 'خطا در ذخیره کالا: ' + error.message);
        }
    }

    async editProduct(code) {
        const product = await this.getProduct(code);
        if (product) {
            document.getElementById('productModalTitle').textContent = 'ویرایش کالا';
            document.getElementById('editProductCode').value = code;
            document.getElementById('productCode').value = product.code;
            document.getElementById('productName').value = product.name;
            document.getElementById('productPrice').value = product.price;
            openModal('productModal');
        }
    }

    async confirmDeleteProduct(code) {
        if (confirm('آیا از حذف این کالا اطمینان دارید؟')) {
            try {
                await this.deleteProduct(code);
                this.showAlert('success', 'کالا با موفقیت حذف شد');
                this.loadProducts();
                this.loadDashboard();
            } catch (error) {
                this.showAlert('danger', 'خطا در حذف کالا');
            }
        }
    }

    // ==================== Excel Import ====================
    async importFromExcel(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
                const rows = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });

                let imported = 0;
                for (let i = 1; i < rows.length; i++) {
                    const row = rows[i];
                    if (row[0] && row[1] && row[2]) {
                        const product = {
                            code: String(row[0]),
                            name: String(row[1]),
                            price: parseFloat(row[2])
                        };
                        try {
                            await this.addProduct(product);
                            imported++;
                        } catch (error) {
                            // Skip duplicates
                        }
                    }
                }

                this.showAlert('success', `${imported} کالا با موفقیت وارد شد`);
                this.loadProducts();
                this.loadDashboard();
            } catch (error) {
                this.showAlert('danger', 'خطا در خواندن فایل اکسل');
            }
        };
        reader.readAsArrayBuffer(file);
        event.target.value = '';
    }

    // ==================== Invoices ====================
    async loadInvoices() {
        const invoices = await this.getAllInvoices();
        const tbody = document.getElementById('invoicesTableBody');
        tbody.innerHTML = '';

        invoices.reverse().forEach((invoice, index) => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td class="persian-num">${this.toPersianNumber(invoices.length - index)}</td>
                <td>${invoice.customerName}</td>
                <td class="persian-num">${this.formatDate(invoice.date)}</td>
                <td class="persian-num">${this.toPersianNumber(invoice.cartonCount || 0)}</td>
                <td class="persian-num">${this.formatCurrency(invoice.total)}</td>
                <td>
                    <button class="btn btn-primary btn-sm" onclick="app.viewInvoice(${invoice.id})">مشاهده</button>
                    <button class="btn btn-warning btn-sm" onclick="app.editInvoice(${invoice.id})">ویرایش</button>
                    <button class="btn btn-danger btn-sm" onclick="app.confirmDeleteInvoice(${invoice.id})">حذف</button>
                    <button class="btn btn-success btn-sm" onclick="app.printInvoice(${invoice.id})">PDF</button>
                </td>
            `;
            tbody.appendChild(row);
        });
    }

    async saveInvoice(event) {
        event.preventDefault();

        if (this.currentInvoiceItems.length === 0) {
            this.showAlert('danger', 'لطفاً حداقل یک قلم کالا اضافه کنید');
            return;
        }

        const customerName = document.getElementById('customerName').value;
        const date = document.getElementById('invoiceDate').value;
        const cartonCount = parseInt(document.getElementById('cartonCount').value) || 0;
        const editId = document.getElementById('editInvoiceId').value;

        const total = this.currentInvoiceItems.reduce((sum, item) => sum + item.total, 0);

        const invoice = {
            customerName,
            date,
            cartonCount,
            items: this.currentInvoiceItems,
            total
        };

        try {
            if (editId) {
                invoice.id = parseInt(editId);
                await this.updateInvoice(invoice);
            } else {
                await this.addInvoice(invoice);
            }

            this.showAlert('success', 'فاکتور با موفقیت ذخیره شد');
            closeModal('invoiceModal');
            this.currentInvoiceItems = [];
            this.loadInvoices();
            this.loadDashboard();
        } catch (error) {
            this.showAlert('danger', 'خطا در ذخیره فاکتور');
        }
    }

    async addInvoiceItem() {
        const productCode = document.getElementById('selectProduct').value;
        const quantity = parseInt(document.getElementById('itemQuantity').value);

        if (!productCode) {
            this.showAlert('danger', 'لطفاً یک کالا انتخاب کنید');
            return;
        }

        const product = await this.getProduct(productCode);
        if (!product) return;

        const item = {
            code: product.code,
            name: product.name,
            price: product.price,
            quantity: quantity,
            total: product.price * quantity
        };

        this.currentInvoiceItems.push(item);
        this.renderInvoiceItems();

        // Reset
        document.getElementById('selectProduct').value = '';
        document.getElementById('itemQuantity').value = '1';
    }

    renderInvoiceItems() {
        const container = document.getElementById('invoiceItems');
        container.innerHTML = '';

        this.currentInvoiceItems.forEach((item, index) => {
            const div = document.createElement('div');
            div.className = 'invoice-item';
            div.innerHTML = `
                <div>${item.name}</div>
                <div class="persian-num">تعداد: ${this.toPersianNumber(item.quantity)}</div>
                <div class="persian-num">${this.formatCurrency(item.total)}</div>
                <button class="btn btn-danger btn-sm" onclick="app.removeInvoiceItem(${index})">حذف</button>
            `;
            container.appendChild(div);
        });

        const total = this.currentInvoiceItems.reduce((sum, item) => sum + item.total, 0);
        document.getElementById('invoiceTotal').textContent = this.formatCurrency(total);
    }

    removeInvoiceItem(index) {
        this.currentInvoiceItems.splice(index, 1);
        this.renderInvoiceItems();
    }

    async editInvoice(id) {
        const invoices = await this.getAllInvoices();
        const invoice = invoices.find(inv => inv.id === id);
        
        if (invoice) {
            document.getElementById('invoiceModalTitle').textContent = 'ویرایش فاکتور';
            document.getElementById('editInvoiceId').value = id;
            document.getElementById('customerName').value = invoice.customerName;
            document.getElementById('invoiceDate').value = invoice.date;
            document.getElementById('cartonCount').value = invoice.cartonCount || '';
            
            this.currentInvoiceItems = [...invoice.items];
            this.renderInvoiceItems();
            
            openModal('invoiceModal');
        }
    }

    async confirmDeleteInvoice(id) {
        if (confirm('آیا از حذف این فاکتور اطمینان دارید؟')) {
            try {
                await this.deleteInvoice(id);
                this.showAlert('success', 'فاکتور با موفقیت حذف شد');
                this.loadInvoices();
                this.loadDashboard();
            } catch (error) {
                this.showAlert('danger', 'خطا در حذف فاکتور');
            }
        }
    }

    // ==================== QR Scanner ====================
    toggleQRScanner() {
        const qrReader = document.getElementById('qr-reader');
        
        if (qrReader.classList.contains('hidden')) {
            qrReader.classList.remove('hidden');
            this.startQRScanner();
        } else {
            qrReader.classList.add('hidden');
            this.stopQRScanner();
        }
    }

    async startQRScanner() {
        if (!this.qrScanner) {
            this.qrScanner = new Html5Qrcode("qr-reader");
        }

        try {
            await this.qrScanner.start(
                { facingMode: "environment" },
                { fps: 10, qrbox: 250 },
                async (decodedText) => {
                    const product = await this.getProduct(decodedText);
                    if (product) {
                        document.getElementById('selectProduct').value = product.code;
                        this.showAlert('success', `کالا پیدا شد: ${product.name}`);
                    } else {
                        this.showAlert('danger', 'کالا یافت نشد');
                    }
                    this.stopQRScanner();
                }
            );
        } catch (err) {
            this.showAlert('danger', 'خطا در دسترسی به دوربین');
        }
    }

    async stopQRScanner() {
        if (this.qrScanner) {
            try {
                await this.qrScanner.stop();
                document.getElementById('qr-reader').classList.add('hidden');
            } catch (err) {
                // Ignore
            }
        }
    }

    // ==================== Reports ====================
    async generateDailyReport() {
        const date = document.getElementById('reportDate').value;
        if (!date) return;

        const invoices = await this.getAllInvoices();
        const dayInvoices = invoices.filter(inv => inv.date === date);

        const reportContent = document.getElementById('reportContent');
        
        if (dayInvoices.length === 0) {
            reportContent.innerHTML = '<div class="alert alert-danger">فاکتوری برای این تاریخ یافت نشد</div>';
            return;
        }

        const grandTotal = dayInvoices.reduce((sum, inv) => sum + inv.total, 0);

        let html = `
            <div class="table-container">
                <h3>گزارش فروش روز ${this.formatDate(date)}</h3>
                <table class="pdf-table">
                    <thead>
                        <tr>
                            <th>ردیف</th>
                            <th>نام مشتری</th>
                            <th>تعداد کارتن</th>
                            <th>مبلغ کل</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        dayInvoices.forEach((invoice, index) => {
            html += `
                <tr>
                    <td class="persian-num">${this.toPersianNumber(index + 1)}</td>
                    <td>${invoice.customerName}</td>
                    <td class="persian-num">${this.toPersianNumber(invoice.cartonCount || 0)}</td>
                    <td class="persian-num">${this.formatCurrency(invoice.total)}</td>
                </tr>
            `;
        });

        html += `
                    </tbody>
                    <tfoot>
                        <tr style="background: #f8f9fa; font-weight: bold;">
                            <td colspan="3">جمع کل:</td>
                            <td class="persian-num">${this.formatCurrency(grandTotal)}</td>
                        </tr>
                    </tfoot>
                </table>
                <button class="btn btn-success" style="margin-top: 1rem;" onclick="app.printDailyReport()">
                    📄 دریافت PDF گزارش
                </button>
            </div>
        `;

        reportContent.innerHTML = html;
    }

    // ==================== PDF Generation ====================
    async printInvoice(id) {
        const invoices = await this.getAllInvoices();
        const invoice = invoices.find(inv => inv.id === id);
        if (!invoice) return;

        const pdfContent = document.getElementById('pdfContent');
        pdfContent.className = 'pdf-content generating';

        let itemsHtml = '';
        invoice.items.forEach((item, index) => {
            itemsHtml += `
                <tr>
                    <td class="persian-num">${this.toPersianNumber(index + 1)}</td>
                    <td>${item.name}</td>
                    <td class="persian-num">${this.toPersianNumber(item.quantity)}</td>
                    <td class="persian-num">${this.formatCurrency(item.price)}</td>
                    <td class="persian-num">${this.formatCurrency(item.total)}</td>
                </tr>
            `;
        });

        pdfContent.innerHTML = `
            <div style="font-family: Vazirmatn; padding: 20px;">
                <div class="pdf-header">
                    <h1 style="color: #0d6efd;">فاکتور فروش</h1>
                    <p>تاریخ: ${this.formatDate(invoice.date)}</p>
                    <p>مشتری: ${invoice.customerName}</p>
                    ${invoice.cartonCount ? `<p>تعداد کارتن: ${this.toPersianNumber(invoice.cartonCount)}</p>` : ''}
                </div>
                
                <table class="pdf-table">
                    <thead>
                        <tr>
                            <th>ردیف</th>
                            <th>نام کالا</th>
                            <th>تعداد</th>
                            <th>قیمت واحد</th>
                            <th>جمع</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${itemsHtml}
                    </tbody>
                </table>
                
                <div class="pdf-footer">
                    <p>جمع کل: ${this.formatCurrency(invoice.total)} تومان</p>
                </div>
            </div>
        `;

        setTimeout(() => {
            this.generatePDF(pdfContent, `فاکتور_${invoice.customerName}_${invoice.date}.pdf`);
        }, 500);
    }

    async printDailyReport() {
        const date = document.getElementById('reportDate').value;
        const invoices = await this.getAllInvoices();
        const dayInvoices = invoices.filter(inv => inv.date === date);

        if (dayInvoices.length === 0) return;

        const pdfContent = document.getElementById('pdfContent');
        pdfContent.className = 'pdf-content generating';

        const grandTotal = dayInvoices.reduce((sum, inv) => sum + inv.total, 0);

        let rowsHtml = '';
        dayInvoices.forEach((invoice, index) => {
            rowsHtml += `
                <tr>
                    <td class="persian-num">${this.toPersianNumber(index + 1)}</td>
                    <td>${invoice.customerName}</td>
                    <td class="persian-num">${this.toPersianNumber(invoice.cartonCount || 0)}</td>
                    <td class="persian-num">${this.formatCurrency(invoice.total)}</td>
                </tr>
            `;
        });

        pdfContent.innerHTML = `
            <div style="font-family: Vazirmatn; padding: 20px;">
                <div class="pdf-header">
                    <h1 style="color: #0d6efd;">گزارش فروش روزانه</h1>
                    <p>تاریخ: ${this.formatDate(date)}</p>
                </div>
                
                <table class="pdf-table">
                    <thead>
                        <tr>
                            <th>ردیف</th>
                            <th>نام مشتری</th>
                            <th>تعداد کارتن</th>
                            <th>مبلغ کل</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml}
                    </tbody>
                    <tfoot>
                        <tr style="background: #0d6efd; color: white; font-weight: bold;">
                            <td colspan="3">جمع کل:</td>
                            <td class="persian-num">${this.formatCurrency(grandTotal)}</td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        `;

        setTimeout(() => {
            this.generatePDF(pdfContent, `گزارش_روزانه_${date}.pdf`);
        }, 500);
    }

    async generatePDF(element, filename) {
        try {
            const canvas = await html2canvas(element, {
                scale: 2,
                useCORS: true,
                logging: false,
                backgroundColor: '#ffffff'
            });

            const imgData = canvas.toDataURL('image/png');
            const pdf = new jspdf.jsPDF('p', 'mm', 'a4');
            
            const imgWidth = 210;
            const imgHeight = (canvas.height * imgWidth) / canvas.width;
            
            pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight);
            pdf.save(filename);

            element.className = 'pdf-content';
            this.showAlert('success', 'PDF با موفقیت ایجاد شد');
        } catch (error) {
            this.showAlert('danger', 'خطا در ایجاد PDF');
            element.className = 'pdf-content';
        }
    }

    // ==================== Backup & Restore ====================
    async exportBackup() {
        const products = await this.getAllProducts();
        const invoices = await this.getAllInvoices();

        const backup = {
            version: '1.0',
            date: new Date().toISOString(),
            products,
            invoices
        };

        const dataStr = JSON.stringify(backup, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(dataBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `backup_${new Date().toISOString().split('T')[0]}.json`;
        link.click();

        this.showAlert('success', 'پشتیبان‌گیری با موفقیت انجام شد');
    }

    // ==================== Utility Functions ====================
    toPersianNumber(num) {
        const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
        return String(num).replace(/\d/g, digit => persianDigits[digit]);
    }

    formatCurrency(amount) {
        const formatted = amount.toLocaleString('fa-IR');
        return this.toPersianNumber(formatted);
    }

    formatDate(dateStr) {
        const [year, month, day] = dateStr.split('-');
        return `${this.toPersianNumber(year)}/${this.toPersianNumber(month)}/${this.toPersianNumber(day)}`;
    }

    showAlert(type, message) {
        const alertDiv = document.createElement('div');
        alertDiv.className = `alert alert-${type}`;
        alertDiv.textContent = message;
        alertDiv.style.position = 'fixed';
        alertDiv.style.top = '80px';
        alertDiv.style.left = '50%';
        alertDiv.style.transform = 'translateX(-50%)';
        alertDiv.style.zIndex = '9999';
        alertDiv.style.minWidth = '300px';

        document.body.appendChild(alertDiv);

        setTimeout(() => {
            alertDiv.remove();
        }, 3000);
    }

    setupServiceWorker() {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('sw.js').catch(() => {
                // Service worker registration failed
            });
        }
    }

    async viewInvoice(id) {
        await this.editInvoice(id);
    }
}

// Global functions for onclick handlers
function openModal(modalId) {
    document.getElementById(modalId).classList.add('active');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
    
    if (modalId === 'productModal') {
        document.getElementById('productForm').reset();
        document.getElementById('editProductCode').value = '';
        document.getElementById('productModalTitle').textContent = 'افزودن کالای جدید';
    }
    
    if (modalId === 'invoiceModal') {
        document.getElementById('invoiceForm').reset();
        document.getElementById('editInvoiceId').value = '';
        document.getElementById('invoiceModalTitle').textContent = 'فاکتور جدید';
        app.currentInvoiceItems = [];
        document.getElementById('invoiceItems').innerHTML = '';
        document.getElementById('invoiceTotal').textContent = '۰';
        const today = new Date().toISOString().split('T')[0];
        document.getElementById('invoiceDate').value = today;
        
        if (app.qrScanner) {
            app.stopQRScanner();
        }
    }
}

function showAddProductModal() {
    document.getElementById('productForm').reset();
    document.getElementById('editProductCode').value = '';
    document.getElementById('productModalTitle').textContent = 'افزودن کالای جدید';
    openModal('productModal');
}

function showNewInvoiceModal() {
    document.getElementById('invoiceForm').reset();
    document.getElementById('editInvoiceId').value = '';
    document.getElementById('invoiceModalTitle').textContent = 'فاکتور جدید';
    app.currentInvoiceItems = [];
    document.getElementById('invoiceItems').innerHTML = '';
    document.getElementById('invoiceTotal').textContent = '۰';
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('invoiceDate').value = today;
    openModal('invoiceModal');
}

// Initialize app
const app = new SalesApp();
