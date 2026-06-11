/* PerfumePay
   Aplicação front-end pura para gestão de clientes, produtos e vendas de perfumes.
   Dados persistidos no LocalStorage.
*/

const STORAGE_KEYS = {
  clients: "perfumePay_clients_v2",
  products: "perfumePay_products_v2",
  sales: "perfumePay_sales_v2",
  installments: "perfumePay_installments_v2",
  theme: "perfumePay_theme_v1",

  // Chaves antigas para migração automática.
  oldClients: "perfumePay_clients_v1",
  oldSales: "perfumePay_sales_v1",
  oldInstallments: "perfumePay_installments_v1"
};

const STATUS = {
  paid: "Pago",
  pending: "Pendente",
  late: "Atrasado"
};

let clients = [];
let products = [];
let sales = [];
let installments = [];
let currentSaleFilter = "Todos";
let statusChartInstance = null;
let financeChartInstance = null;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

document.addEventListener("DOMContentLoaded", () => {
  migrateOldDataIfNeeded();
  loadState();
  applySavedTheme();
  setDefaultSaleDate();
  bindEvents();
  renderApp();
  updateSalePreview();
});

/* -----------------------------
   Estado, migração e persistência
----------------------------- */

function migrateOldDataIfNeeded() {
  const alreadyHasV2 =
    localStorage.getItem(STORAGE_KEYS.clients) ||
    localStorage.getItem(STORAGE_KEYS.products) ||
    localStorage.getItem(STORAGE_KEYS.sales);

  if (alreadyHasV2) return;

  const oldClients = readFromStorage(STORAGE_KEYS.oldClients, []);
  const oldSales = readFromStorage(STORAGE_KEYS.oldSales, []);
  const oldInstallments = readFromStorage(STORAGE_KEYS.oldInstallments, []);

  if (!oldClients.length && !oldSales.length) return;

  const migratedClients = oldClients.map((client) => ({
    id: client.id,
    name: client.name,
    cpf: client.cpf,
    whatsapp: client.whatsapp || client.phone || "",
    createdAt: client.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }));

  const productMap = new Map();

  oldSales.forEach((sale) => {
    const productName = sale.product || "Produto sem nome";
    const key = productName.toLowerCase();

    if (!productMap.has(key)) {
      productMap.set(key, {
        id: generateId("prod"),
        name: productName,
        price: Number(sale.unitValue || 0),
        category: "Migrado",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    }
  });

  const migratedProducts = Array.from(productMap.values());

  const migratedSales = oldSales.map((sale) => {
    const productName = sale.product || "Produto sem nome";
    const product = migratedProducts.find((item) => item.name.toLowerCase() === productName.toLowerCase());

    return {
      ...sale,
      productId: product?.id || "",
      productName,
      unitValue: Number(sale.unitValue || product?.price || 0)
    };
  });

  localStorage.setItem(STORAGE_KEYS.clients, JSON.stringify(migratedClients));
  localStorage.setItem(STORAGE_KEYS.products, JSON.stringify(migratedProducts));
  localStorage.setItem(STORAGE_KEYS.sales, JSON.stringify(migratedSales));
  localStorage.setItem(STORAGE_KEYS.installments, JSON.stringify(oldInstallments));
}

function loadState() {
  clients = readFromStorage(STORAGE_KEYS.clients, []);
  products = readFromStorage(STORAGE_KEYS.products, []);
  sales = readFromStorage(STORAGE_KEYS.sales, []);
  installments = readFromStorage(STORAGE_KEYS.installments, []);
}

function readFromStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    console.error(`Erro ao ler ${key}`, error);
    return fallback;
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEYS.clients, JSON.stringify(clients));
  localStorage.setItem(STORAGE_KEYS.products, JSON.stringify(products));
  localStorage.setItem(STORAGE_KEYS.sales, JSON.stringify(sales));
  localStorage.setItem(STORAGE_KEYS.installments, JSON.stringify(installments));
}

function generateId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/* -----------------------------
   Eventos
----------------------------- */

function bindEvents() {
  $$(".nav-item").forEach((button) => {
    button.addEventListener("click", () => switchScreen(button.dataset.target));
  });

  $("#themeToggle").addEventListener("click", toggleTheme);

  $("#clientForm").addEventListener("submit", handleClientSubmit);
  $("#cancelClientEditBtn").addEventListener("click", resetClientForm);
  $("#clientSearch").addEventListener("input", renderClients);

  $("#productForm").addEventListener("submit", handleProductSubmit);
  $("#cancelProductEditBtn").addEventListener("click", resetProductForm);
  $("#productSearch").addEventListener("input", renderProducts);

  $("#saleForm").addEventListener("submit", handleSaleSubmit);
  $("#cancelSaleEditBtn").addEventListener("click", resetSaleForm);

  [
    "#saleProduct",
    "#saleUnitValue",
    "#saleQuantity",
    "#saleInstallments",
    "#saleHasIncrease",
    "#saleIncreasePercent"
  ].forEach((selector) => {
    $(selector).addEventListener("input", updateSalePreview);
    $(selector).addEventListener("change", updateSalePreview);
  });

  $("#saleProduct").addEventListener("change", handleSaleProductChange);
  $("#saleHasIncrease").addEventListener("change", handleIncreaseToggle);

  $$(".chip").forEach((button) => {
    button.addEventListener("click", () => {
      currentSaleFilter = button.dataset.filter;
      $$(".chip").forEach((chip) => chip.classList.remove("active"));
      button.classList.add("active");
      renderSales();
    });
  });

  $("#closeClientModal").addEventListener("click", closeClientModal);
  $("#clientModal").addEventListener("click", (event) => {
    if (event.target.id === "clientModal") closeClientModal();
  });

  $("#exportClientsBtn").addEventListener("click", exportClientsExcel);
  $("#exportProductsBtn").addEventListener("click", exportProductsExcel);
  $("#exportSalesBtn").addEventListener("click", exportSalesExcel);
  $("#exportPdfBtn").addEventListener("click", exportPdfReport);
  $("#backupBtn").addEventListener("click", exportBackupJson);
  $("#restoreInput").addEventListener("change", restoreBackupJson);

  $("#seedDemoBtn").addEventListener("click", seedDemoData);
}

/* -----------------------------
   Navegação e tema
----------------------------- */

function switchScreen(screenId) {
  $$(".screen").forEach((screen) => {
    screen.classList.toggle("active", screen.id === screenId);
  });

  $$(".nav-item").forEach((button) => {
    button.classList.toggle("active", button.dataset.target === screenId);
  });

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function applySavedTheme() {
  const theme = localStorage.getItem(STORAGE_KEYS.theme);
  if (theme === "dark") {
    document.documentElement.dataset.theme = "dark";
  }
}

function toggleTheme() {
  const isDark = document.documentElement.dataset.theme === "dark";

  if (isDark) {
    document.documentElement.removeAttribute("data-theme");
    localStorage.setItem(STORAGE_KEYS.theme, "light");
  } else {
    document.documentElement.dataset.theme = "dark";
    localStorage.setItem(STORAGE_KEYS.theme, "dark");
  }

  renderDashboard();
}

/* -----------------------------
   Clientes
----------------------------- */

function handleClientSubmit(event) {
  event.preventDefault();

  const id = $("#clientId").value;
  const payload = {
    id: id || generateId("cli"),
    name: normalizeText($("#clientName").value),
    cpf: maskCpf($("#clientCpf").value),
    whatsapp: normalizeText($("#clientWhatsapp").value),
    createdAt: id ? clients.find((client) => client.id === id)?.createdAt : new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  if (!payload.name || !payload.cpf || !payload.whatsapp) {
    showToast("Preencha nome, CPF e WhatsApp.", "warning");
    return;
  }

  const cpfAlreadyExists = clients.some((client) => client.cpf === payload.cpf && client.id !== payload.id);
  if (cpfAlreadyExists) {
    showToast("Já existe um cliente com este CPF.", "error");
    return;
  }

  if (id) {
    clients = clients.map((client) => (client.id === id ? payload : client));
    showToast("Cliente atualizado com sucesso.", "success");
  } else {
    clients.unshift(payload);
    showToast("Cliente cadastrado com sucesso.", "success");
  }

  saveState();
  resetClientForm();
  renderApp();
}

function resetClientForm() {
  $("#clientForm").reset();
  $("#clientId").value = "";
  $("#clientFormTitle").textContent = "Novo cliente";
  $("#cancelClientEditBtn").classList.add("hidden");
}

function editClient(clientId) {
  const client = getClientById(clientId);
  if (!client) return;

  switchScreen("clientsScreen");

  $("#clientId").value = client.id;
  $("#clientName").value = client.name;
  $("#clientCpf").value = client.cpf;
  $("#clientWhatsapp").value = client.whatsapp || "";
  $("#clientFormTitle").textContent = "Editar cliente";
  $("#cancelClientEditBtn").classList.remove("hidden");

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function deleteClient(clientId) {
  const client = getClientById(clientId);
  if (!client) return;

  const hasSales = sales.some((sale) => sale.clientId === clientId);
  const message = hasSales
    ? `Excluir ${client.name}? As vendas e parcelas deste cliente também serão removidas.`
    : `Excluir ${client.name}?`;

  if (!confirm(message)) return;

  const saleIds = sales.filter((sale) => sale.clientId === clientId).map((sale) => sale.id);
  clients = clients.filter((item) => item.id !== clientId);
  sales = sales.filter((sale) => sale.clientId !== clientId);
  installments = installments.filter((item) => !saleIds.includes(item.saleId));

  saveState();
  renderApp();
  showToast("Cliente removido.", "success");
}

function getClientById(clientId) {
  return clients.find((client) => client.id === clientId);
}

function renderClients() {
  const list = $("#clientList");
  const query = normalizeSearch($("#clientSearch").value);

  const filtered = clients.filter((client) => {
    const haystack = normalizeSearch(`${client.name} ${client.cpf} ${client.whatsapp}`);
    return haystack.includes(query);
  });

  if (!filtered.length) {
    list.innerHTML = emptyState(
      "Nenhum cliente encontrado",
      "Cadastre um novo cliente ou ajuste sua busca."
    );
    return;
  }

  list.innerHTML = filtered.map((client) => {
    const totals = getClientTotals(client.id);

    return `
      <article class="client-card">
        <div class="client-main">
          <div>
            <h3>${escapeHtml(client.name)}</h3>
            <p>CPF: ${escapeHtml(client.cpf)}</p>
            <p>WhatsApp: ${escapeHtml(client.whatsapp)}</p>
          </div>

          <a class="whatsapp-circle" href="${whatsappLink(client.whatsapp)}" target="_blank" rel="noopener" title="Abrir WhatsApp" aria-label="Abrir WhatsApp de ${escapeHtml(client.name)}">
            ☘
          </a>
        </div>

        <div class="client-metrics">
          <div class="metric-pill">
            <span>Total comprado</span>
            <strong>${formatCurrency(totals.spent)}</strong>
          </div>
          <div class="metric-pill">
            <span>Total pendente</span>
            <strong>${formatCurrency(totals.pending)}</strong>
          </div>
        </div>

        <div class="actions-row">
          <button class="action-button primary-action" type="button" onclick="openClientHistory('${client.id}')">Histórico</button>
          <button class="action-button" type="button" onclick="editClient('${client.id}')">Editar</button>
          <button class="action-button danger-action" type="button" onclick="deleteClient('${client.id}')">Excluir</button>
        </div>
      </article>
    `;
  }).join("");
}

function openClientHistory(clientId) {
  const client = getClientById(clientId);
  if (!client) return;

  const clientSales = sales
    .filter((sale) => sale.clientId === clientId)
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  const totals = getClientTotals(clientId);

  $("#modalClientName").textContent = client.name;
  $("#modalClientInfo").textContent = `${client.cpf} • WhatsApp ${client.whatsapp}`;
  $("#modalTotalGasto").textContent = formatCurrency(totals.spent);
  $("#modalTotalPago").textContent = formatCurrency(totals.paid);
  $("#modalTotalPendente").textContent = formatCurrency(totals.pending);

  $("#modalClientDetails").innerHTML = `
    <strong>Dados do cliente</strong>
    <span>CPF: ${escapeHtml(client.cpf)}</span>
    <span>WhatsApp: ${escapeHtml(client.whatsapp)}</span>
    <a class="action-button success-action" href="${whatsappLink(client.whatsapp)}" target="_blank" rel="noopener">Abrir WhatsApp</a>
  `;

  const history = $("#modalSalesHistory");

  if (!clientSales.length) {
    history.innerHTML = emptyState("Sem compras cadastradas", "As vendas deste cliente aparecerão aqui.");
  } else {
    history.innerHTML = clientSales.map((sale) => {
      const saleInstallments = installments.filter((item) => item.saleId === sale.id);

      return `
        <article class="sale-card">
          <div class="sale-main">
            <div>
              <h3>${escapeHtml(getSaleProductName(sale))}</h3>
              <p>${formatDate(sale.date)} • ${sale.quantity} un. • ${formatCurrency(sale.unitValue)} cada</p>
              <p>Total final: <strong>${formatCurrency(sale.finalValue)}</strong></p>
            </div>
            <span class="status-badge ${sale.status}">${sale.status}</span>
          </div>

          <div class="installment-list">
            ${saleInstallments.map((item) => `
              <div class="installment-item">
                <span>Parcela ${item.number}/${item.totalInstallments}</span>
                <strong>${formatCurrency(item.value)}</strong>
              </div>
            `).join("")}
          </div>
        </article>
      `;
    }).join("");
  }

  $("#clientModal").classList.remove("hidden");
}

function closeClientModal() {
  $("#clientModal").classList.add("hidden");
}

/* -----------------------------
   Produtos
----------------------------- */

function handleProductSubmit(event) {
  event.preventDefault();

  const id = $("#productId").value;
  const payload = {
    id: id || generateId("prod"),
    name: normalizeText($("#productName").value),
    price: toNumber($("#productPrice").value),
    category: normalizeText($("#productCategory").value),
    createdAt: id ? products.find((product) => product.id === id)?.createdAt : new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  if (!payload.name || payload.price <= 0) {
    showToast("Informe nome do produto e valor unitário válido.", "warning");
    return;
  }

  const productAlreadyExists = products.some((product) => {
    return normalizeSearch(product.name) === normalizeSearch(payload.name) && product.id !== payload.id;
  });

  if (productAlreadyExists) {
    showToast("Já existe um produto com este nome.", "error");
    return;
  }

  if (id) {
    products = products.map((product) => (product.id === id ? payload : product));
    updateOpenSalesProductSnapshot(payload);
    showToast("Produto atualizado com sucesso.", "success");
  } else {
    products.unshift(payload);
    showToast("Produto cadastrado com sucesso.", "success");
  }

  saveState();
  resetProductForm();
  renderApp();
}

function updateOpenSalesProductSnapshot(product) {
  // Vendas antigas continuam com o preço fechado no momento da venda.
  // Atualizamos apenas o nome salvo para manter histórico legível.
  sales = sales.map((sale) => {
    if (sale.productId !== product.id) return sale;
    return {
      ...sale,
      productName: product.name
    };
  });
}

function resetProductForm() {
  $("#productForm").reset();
  $("#productId").value = "";
  $("#productFormTitle").textContent = "Novo produto";
  $("#cancelProductEditBtn").classList.add("hidden");
}

function editProduct(productId) {
  const product = getProductById(productId);
  if (!product) return;

  switchScreen("productsScreen");

  $("#productId").value = product.id;
  $("#productName").value = product.name;
  $("#productPrice").value = product.price;
  $("#productCategory").value = product.category || "";
  $("#productFormTitle").textContent = "Editar produto";
  $("#cancelProductEditBtn").classList.remove("hidden");

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function deleteProduct(productId) {
  const product = getProductById(productId);
  if (!product) return;

  const hasSales = sales.some((sale) => sale.productId === productId);
  const message = hasSales
    ? `Excluir ${product.name}? As vendas antigas continuarão salvas com o nome e preço da época.`
    : `Excluir ${product.name}?`;

  if (!confirm(message)) return;

  products = products.filter((item) => item.id !== productId);

  saveState();
  renderApp();
  showToast("Produto removido.", "success");
}

function getProductById(productId) {
  return products.find((product) => product.id === productId);
}

function renderProducts() {
  const list = $("#productList");
  const query = normalizeSearch($("#productSearch").value);

  const filtered = products.filter((product) => {
    const haystack = normalizeSearch(`${product.name} ${product.category}`);
    return haystack.includes(query);
  });

  if (!filtered.length) {
    list.innerHTML = emptyState(
      "Nenhum produto encontrado",
      "Cadastre seus perfumes para puxar preço automático nas vendas."
    );
    return;
  }

  list.innerHTML = filtered.map((product) => {
    const usageCount = sales.filter((sale) => sale.productId === product.id).length;

    return `
      <article class="product-card">
        <div class="product-main">
          <div>
            <h3>${escapeHtml(product.name)}</h3>
            <p>${escapeHtml(product.category || "Sem categoria")}</p>
          </div>
          <span class="status-badge Pago">Ativo</span>
        </div>

        <div class="product-metrics">
          <div class="metric-pill">
            <span>Preço unitário</span>
            <strong>${formatCurrency(product.price)}</strong>
          </div>
          <div class="metric-pill">
            <span>Vendas</span>
            <strong>${usageCount}</strong>
          </div>
        </div>

        <div class="actions-row">
          <button class="action-button primary-action" type="button" onclick="startSaleWithProduct('${product.id}')">Vender</button>
          <button class="action-button" type="button" onclick="editProduct('${product.id}')">Editar</button>
          <button class="action-button danger-action" type="button" onclick="deleteProduct('${product.id}')">Excluir</button>
        </div>
      </article>
    `;
  }).join("");
}

function startSaleWithProduct(productId) {
  switchScreen("salesScreen");
  $("#saleProduct").value = productId;
  handleSaleProductChange();
}

/* -----------------------------
   Vendas
----------------------------- */

function handleSaleSubmit(event) {
  event.preventDefault();

  if (!clients.length) {
    showToast("Cadastre um cliente antes de lançar uma venda.", "warning");
    switchScreen("clientsScreen");
    return;
  }

  if (!products.length) {
    showToast("Cadastre um produto antes de lançar uma venda.", "warning");
    switchScreen("productsScreen");
    return;
  }

  const id = $("#saleId").value;
  const selectedProduct = getProductById($("#saleProduct").value);
  const calculation = calculateSaleValues();

  const payload = {
    id: id || generateId("sale"),
    clientId: $("#saleClient").value,
    productId: selectedProduct?.id || "",
    productName: selectedProduct?.name || "Produto removido",
    date: $("#saleDate").value,
    unitValue: calculation.unitValue,
    quantity: calculation.quantity,
    totalValue: calculation.totalValue,
    installmentsCount: calculation.installmentsCount,
    hasIncrease: calculation.hasIncrease,
    increasePercent: calculation.increasePercent,
    finalValue: calculation.finalValue,
    installmentValue: calculation.installmentValue,
    status: $("#saleStatus").value,
    createdAt: id ? sales.find((sale) => sale.id === id)?.createdAt : new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  if (!payload.clientId || !payload.productId || !payload.date || payload.unitValue <= 0 || payload.quantity <= 0) {
    showToast("Preencha cliente, produto, quantidade e data da venda.", "warning");
    return;
  }

  if (id) {
    sales = sales.map((sale) => (sale.id === id ? payload : sale));
    installments = installments.filter((item) => item.saleId !== id);
    installments.push(...createInstallments(payload));
    showToast("Venda atualizada com sucesso.", "success");
  } else {
    sales.unshift(payload);
    installments.push(...createInstallments(payload));
    showToast("Venda cadastrada com sucesso.", "success");
  }

  saveState();
  resetSaleForm();
  renderApp();
}

function calculateSaleValues() {
  const selectedProduct = getProductById($("#saleProduct").value);
  const unitValue = selectedProduct ? Number(selectedProduct.price || 0) : toNumber($("#saleUnitValue").value);
  const quantity = Math.max(1, parseInt($("#saleQuantity").value || "1", 10));
  const installmentsCount = Math.max(1, parseInt($("#saleInstallments").value || "1", 10));
  const hasIncrease = $("#saleHasIncrease").value === "sim";
  const increasePercent = hasIncrease ? toNumber($("#saleIncreasePercent").value) : 0;

  const totalValue = unitValue * quantity;
  const finalValue = totalValue + (totalValue * increasePercent / 100);
  const installmentValue = finalValue / installmentsCount;

  return {
    unitValue,
    quantity,
    installmentsCount,
    hasIncrease,
    increasePercent,
    totalValue,
    finalValue,
    installmentValue
  };
}

function createInstallments(sale) {
  const items = [];
  const baseDate = sale.date ? new Date(`${sale.date}T12:00:00`) : new Date();

  for (let index = 1; index <= sale.installmentsCount; index++) {
    const dueDate = new Date(baseDate);
    dueDate.setMonth(dueDate.getMonth() + index - 1);

    items.push({
      id: generateId("parc"),
      saleId: sale.id,
      clientId: sale.clientId,
      number: index,
      totalInstallments: sale.installmentsCount,
      value: roundMoney(sale.installmentValue),
      dueDate: dueDate.toISOString().slice(0, 10),
      status: sale.status
    });
  }

  return items;
}

function resetSaleForm() {
  $("#saleForm").reset();
  $("#saleId").value = "";
  $("#saleQuantity").value = 1;
  $("#saleInstallments").value = 1;
  $("#saleHasIncrease").value = "nao";
  $("#saleIncreasePercent").value = "";
  $("#saleIncreasePercent").disabled = true;
  $("#saleUnitValue").value = "";
  $("#saleFormTitle").textContent = "Nova venda";
  $("#cancelSaleEditBtn").classList.add("hidden");
  setDefaultSaleDate();
  updateSalePreview();
}

function editSale(saleId) {
  const sale = sales.find((item) => item.id === saleId);
  if (!sale) return;

  switchScreen("salesScreen");

  $("#saleId").value = sale.id;
  $("#saleClient").value = sale.clientId;
  $("#saleProduct").value = sale.productId || "";
  $("#saleDate").value = sale.date;
  $("#saleUnitValue").value = sale.unitValue;
  $("#saleQuantity").value = sale.quantity;
  $("#saleInstallments").value = sale.installmentsCount;
  $("#saleHasIncrease").value = sale.hasIncrease ? "sim" : "nao";
  $("#saleIncreasePercent").disabled = !sale.hasIncrease;
  $("#saleIncreasePercent").value = sale.increasePercent || "";
  $("#saleStatus").value = sale.status;
  $("#saleFormTitle").textContent = "Editar venda";
  $("#cancelSaleEditBtn").classList.remove("hidden");

  handleSaleProductChange();
  updateSalePreview();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function deleteSale(saleId) {
  if (!confirm("Excluir esta venda e suas parcelas?")) return;

  sales = sales.filter((sale) => sale.id !== saleId);
  installments = installments.filter((item) => item.saleId !== saleId);

  saveState();
  renderApp();
  showToast("Venda removida.", "success");
}

function updateSaleStatus(saleId, status) {
  sales = sales.map((sale) => {
    if (sale.id !== saleId) return sale;
    return { ...sale, status, updatedAt: new Date().toISOString() };
  });

  installments = installments.map((item) => {
    if (item.saleId !== saleId) return item;
    return { ...item, status };
  });

  saveState();
  renderApp();
  showToast(`Venda marcada como ${status.toLowerCase()}.`, "success");
}

function renderSales() {
  const list = $("#salesList");
  const filtered = currentSaleFilter === "Todos"
    ? sales
    : sales.filter((sale) => sale.status === currentSaleFilter);

  if (!filtered.length) {
    list.innerHTML = emptyState(
      "Nenhuma venda encontrada",
      "Cadastre uma venda ou mude o filtro selecionado."
    );
    return;
  }

  list.innerHTML = filtered.map((sale) => {
    const client = getClientById(sale.clientId);

    return `
      <article class="sale-card">
        <div class="sale-main">
          <div>
            <h3>${escapeHtml(getSaleProductName(sale))}</h3>
            <p>${escapeHtml(client?.name || "Cliente removido")}</p>
            <p class="meta-line">${formatDate(sale.date)} • ${sale.quantity} un. • ${formatCurrency(sale.unitValue)} cada</p>
          </div>
          <span class="status-badge ${sale.status}">${sale.status}</span>
        </div>

        <div class="sale-metrics">
          <div class="metric-pill">
            <span>Valor</span>
            <strong>${formatCurrency(sale.finalValue)}</strong>
          </div>
          <div class="metric-pill">
            <span>Parcelas</span>
            <strong>${sale.installmentsCount}x de ${formatCurrency(sale.installmentValue)}</strong>
          </div>
        </div>

        <div class="actions-row">
          <button class="action-button success-action" type="button" onclick="updateSaleStatus('${sale.id}', 'Pago')">Pago</button>
          <button class="action-button" type="button" onclick="updateSaleStatus('${sale.id}', 'Pendente')">Pendente</button>
          <button class="action-button danger-action" type="button" onclick="updateSaleStatus('${sale.id}', 'Atrasado')">Atrasado</button>
          <button class="action-button" type="button" onclick="editSale('${sale.id}')">Editar</button>
          <button class="action-button danger-action" type="button" onclick="deleteSale('${sale.id}')">Excluir</button>
        </div>
      </article>
    `;
  }).join("");
}

function populateClientSelect() {
  const select = $("#saleClient");
  const currentValue = select.value;

  select.innerHTML = `
    <option value="">Selecione um cliente</option>
    ${clients
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((client) => `<option value="${client.id}">${escapeHtml(client.name)} • ${escapeHtml(client.cpf)}</option>`)
      .join("")}
  `;

  if (clients.some((client) => client.id === currentValue)) {
    select.value = currentValue;
  }
}

function populateProductSelect() {
  const select = $("#saleProduct");
  const currentValue = select.value;

  select.innerHTML = `
    <option value="">Selecione um produto</option>
    ${products
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((product) => `<option value="${product.id}">${escapeHtml(product.name)} • ${formatCurrency(product.price)}</option>`)
      .join("")}
  `;

  if (products.some((product) => product.id === currentValue)) {
    select.value = currentValue;
  }

  handleSaleProductChange();
}

function handleSaleProductChange() {
  const product = getProductById($("#saleProduct").value);
  $("#saleUnitValue").value = product ? product.price : "";
  updateSalePreview();
}

function handleIncreaseToggle() {
  const hasIncrease = $("#saleHasIncrease").value === "sim";
  $("#saleIncreasePercent").disabled = !hasIncrease;

  if (!hasIncrease) {
    $("#saleIncreasePercent").value = "";
  }

  updateSalePreview();
}

function updateSalePreview() {
  const calculation = calculateSaleValues();

  $("#previewTotal").textContent = formatCurrency(calculation.totalValue);
  $("#previewFinal").textContent = formatCurrency(calculation.finalValue);
  $("#previewInstallment").textContent = `${calculation.installmentsCount}x de ${formatCurrency(calculation.installmentValue)}`;
}

function setDefaultSaleDate() {
  $("#saleDate").value = new Date().toISOString().slice(0, 10);
}

function getSaleProductName(sale) {
  const product = getProductById(sale.productId);
  return product?.name || sale.productName || sale.product || "Produto removido";
}

/* -----------------------------
   Dashboard
----------------------------- */

function renderDashboard() {
  const totals = getGlobalTotals();

  $("#totalClientes").textContent = clients.length;
  $("#totalProdutos").textContent = products.length;
  $("#totalVendido").textContent = formatCurrency(totals.sold);
  $("#totalPendente").textContent = formatCurrency(totals.pending);
  $("#quantidadeVendas").textContent = sales.length;

  renderCharts(totals);
}

function getGlobalTotals() {
  return sales.reduce((acc, sale) => {
    acc.sold += sale.finalValue;

    if (sale.status === STATUS.paid) {
      acc.received += sale.finalValue;
    }

    if (sale.status === STATUS.pending || sale.status === STATUS.late) {
      acc.pending += sale.finalValue;
    }

    if (sale.status === STATUS.paid) acc.statusPaid += 1;
    if (sale.status === STATUS.pending) acc.statusPending += 1;
    if (sale.status === STATUS.late) acc.statusLate += 1;

    return acc;
  }, {
    sold: 0,
    received: 0,
    pending: 0,
    statusPaid: 0,
    statusPending: 0,
    statusLate: 0
  });
}

function getClientTotals(clientId) {
  return sales
    .filter((sale) => sale.clientId === clientId)
    .reduce((acc, sale) => {
      acc.spent += sale.finalValue;

      if (sale.status === STATUS.paid) {
        acc.paid += sale.finalValue;
      }

      if (sale.status === STATUS.pending || sale.status === STATUS.late) {
        acc.pending += sale.finalValue;
      }

      return acc;
    }, { spent: 0, paid: 0, pending: 0 });
}

function renderCharts(totals) {
  if (typeof Chart === "undefined") return;

  const chartTextColor = getComputedStyle(document.documentElement).getPropertyValue("--muted").trim();

  if (statusChartInstance) statusChartInstance.destroy();
  if (financeChartInstance) financeChartInstance.destroy();

  statusChartInstance = new Chart($("#statusChart"), {
    type: "doughnut",
    data: {
      labels: ["Pagas", "Pendentes", "Atrasadas"],
      datasets: [{
        data: [totals.statusPaid, totals.statusPending, totals.statusLate],
        backgroundColor: ["#22C55E", "#F59E0B", "#EF4444"],
        borderWidth: 0,
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true,
      cutout: "68%",
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            color: chartTextColor,
            usePointStyle: true,
            padding: 18,
            font: { weight: "700" }
          }
        }
      }
    }
  });

  financeChartInstance = new Chart($("#financeChart"), {
    type: "bar",
    data: {
      labels: ["Recebido", "Pendente"],
      datasets: [{
        label: "Valores",
        data: [roundMoney(totals.received), roundMoney(totals.pending)],
        backgroundColor: ["#22C55E", "#8B5CF6"],
        borderRadius: 18,
        maxBarThickness: 72
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (context) => formatCurrency(context.raw)
          }
        }
      },
      scales: {
        x: {
          ticks: { color: chartTextColor, font: { weight: "700" } },
          grid: { display: false }
        },
        y: {
          ticks: {
            color: chartTextColor,
            callback: (value) => formatCurrency(value)
          },
          grid: { color: "rgba(148, 163, 184, 0.18)" }
        }
      }
    }
  });
}

/* -----------------------------
   Exportações, PDF e Backup
----------------------------- */

function exportClientsExcel() {
  const rows = clients.map((client) => {
    const totals = getClientTotals(client.id);

    return {
      Nome: client.name,
      CPF: client.cpf,
      WhatsApp: client.whatsapp,
      TotalComprado: roundMoney(totals.spent),
      TotalPendente: roundMoney(totals.pending),
      TotalPago: roundMoney(totals.paid)
    };
  });

  exportToExcelOrCsv(rows, "clientes_perfumes", "Clientes");
}

function exportProductsExcel() {
  const rows = products.map((product) => ({
    Produto: product.name,
    ValorUnitario: roundMoney(product.price),
    Categoria: product.category || "",
    Vendas: sales.filter((sale) => sale.productId === product.id).length
  }));

  exportToExcelOrCsv(rows, "produtos_perfumes", "Produtos");
}

function exportSalesExcel() {
  const rows = sales.map((sale) => {
    const client = getClientById(sale.clientId);

    return {
      Cliente: client?.name || "Cliente removido",
      CPF: client?.cpf || "",
      WhatsApp: client?.whatsapp || "",
      DataCompra: formatDate(sale.date),
      Produto: getSaleProductName(sale),
      ValorUnitario: roundMoney(sale.unitValue),
      Quantidade: sale.quantity,
      ValorTotal: roundMoney(sale.totalValue),
      Acrescimo: sale.hasIncrease ? "Sim" : "Não",
      PercentualAcrescimo: sale.increasePercent,
      ValorFinal: roundMoney(sale.finalValue),
      Parcelas: sale.installmentsCount,
      ValorParcela: roundMoney(sale.installmentValue),
      Status: sale.status
    };
  });

  exportToExcelOrCsv(rows, "vendas_perfumes", "Vendas");
}

function exportToExcelOrCsv(rows, fileName, sheetName) {
  if (!rows.length) {
    showToast("Não há dados para exportar.", "warning");
    return;
  }

  if (typeof XLSX !== "undefined") {
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
    XLSX.writeFile(workbook, `${fileName}.xlsx`);
    showToast("Arquivo Excel exportado.", "success");
    return;
  }

  const csv = convertRowsToCsv(rows);
  downloadBlob(csv, `${fileName}.csv`, "text/csv;charset=utf-8;");
  showToast("Biblioteca Excel indisponível. Exportei em CSV.", "warning");
}

function convertRowsToCsv(rows) {
  const headers = Object.keys(rows[0]);
  const escapeCell = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;

  return [
    headers.join(";"),
    ...rows.map((row) => headers.map((header) => escapeCell(row[header])).join(";"))
  ].join("\n");
}

function exportPdfReport() {
  const totals = getGlobalTotals();

  if (typeof window.jspdf === "undefined") {
    window.print();
    showToast("Biblioteca PDF indisponível. Abrindo impressão.", "warning");
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Relatório PerfumePay", 14, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Gerado em ${new Date().toLocaleString("pt-BR")}`, 14, 26);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Resumo financeiro", 14, 40);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);

  const summaryLines = [
    `Total de clientes: ${clients.length}`,
    `Produtos cadastrados: ${products.length}`,
    `Quantidade de vendas: ${sales.length}`,
    `Total vendido: ${formatCurrency(totals.sold)}`,
    `Total recebido: ${formatCurrency(totals.received)}`,
    `Total pendente: ${formatCurrency(totals.pending)}`
  ];

  summaryLines.forEach((line, index) => doc.text(line, 14, 50 + (index * 8)));

  doc.setFont("helvetica", "bold");
  doc.text("Últimas vendas", 14, 108);

  doc.setFont("helvetica", "normal");
  let y = 118;

  const recentSales = sales.slice(0, 12);

  if (!recentSales.length) {
    doc.text("Nenhuma venda cadastrada.", 14, y);
  } else {
    recentSales.forEach((sale) => {
      const client = getClientById(sale.clientId);
      const text = `${formatDate(sale.date)} | ${client?.name || "Cliente removido"} | ${getSaleProductName(sale)} | ${sale.quantity} un. | ${formatCurrency(sale.finalValue)} | ${sale.status}`;
      const split = doc.splitTextToSize(text, 180);
      doc.text(split, 14, y);
      y += split.length * 6 + 4;

      if (y > 280) {
        doc.addPage();
        y = 20;
      }
    });
  }

  doc.save("relatorio_perfumes.pdf");
  showToast("Relatório PDF exportado.", "success");
}

function exportBackupJson() {
  const backup = {
    app: "PerfumePay",
    version: 2,
    exportedAt: new Date().toISOString(),
    clients,
    products,
    sales,
    installments
  };

  downloadBlob(
    JSON.stringify(backup, null, 2),
    `backup_perfumes_${new Date().toISOString().slice(0, 10)}.json`,
    "application/json"
  );

  showToast("Backup JSON gerado.", "success");
}

function restoreBackupJson(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);

      if (!Array.isArray(parsed.clients) || !Array.isArray(parsed.sales) || !Array.isArray(parsed.installments)) {
        throw new Error("Backup inválido.");
      }

      if (!confirm("Restaurar este backup? Os dados atuais serão substituídos.")) {
        event.target.value = "";
        return;
      }

      clients = parsed.clients.map((client) => ({
        id: client.id || generateId("cli"),
        name: client.name || "",
        cpf: client.cpf || "",
        whatsapp: client.whatsapp || client.phone || "",
        createdAt: client.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }));

      products = Array.isArray(parsed.products) ? parsed.products : [];
      sales = parsed.sales;
      installments = parsed.installments;

      saveState();
      renderApp();
      showToast("Backup restaurado com sucesso.", "success");
    } catch (error) {
      console.error(error);
      showToast("Não foi possível restaurar o backup.", "error");
    } finally {
      event.target.value = "";
    }
  };

  reader.readAsText(file);
}

function downloadBlob(content, fileName, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  URL.revokeObjectURL(url);
}

/* -----------------------------
   Render geral
----------------------------- */

function renderApp() {
  populateClientSelect();
  populateProductSelect();
  renderDashboard();
  renderClients();
  renderProducts();
  renderSales();
}

/* -----------------------------
   Dados demo
----------------------------- */

function seedDemoData() {
  if (clients.length || products.length || sales.length) {
    const confirmed = confirm("Adicionar dados demo aos dados atuais?");
    if (!confirmed) return;
  }

  const demoClients = [
    {
      id: generateId("cli"),
      name: "Ana Carolina Silva",
      cpf: "123.456.789-10",
      whatsapp: "(11) 98888-1111",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: generateId("cli"),
      name: "Marcos Oliveira",
      cpf: "987.654.321-00",
      whatsapp: "(16) 99999-2020",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: generateId("cli"),
      name: "Juliana Mendes",
      cpf: "456.789.123-55",
      whatsapp: "(19) 97777-4545",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ];

  const demoProducts = [
    {
      id: generateId("prod"),
      name: "Good Girl 80ml",
      price: 420,
      category: "Feminino premium",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: generateId("prod"),
      name: "Sauvage 100ml",
      price: 510,
      category: "Masculino importado",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: generateId("prod"),
      name: "La Vie Est Belle 100ml",
      price: 390,
      category: "Feminino doce",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ];

  const demoSales = [
    buildDemoSale(demoClients[0].id, demoProducts[0], "2026-06-04", 1, 2, true, 8, STATUS.pending),
    buildDemoSale(demoClients[1].id, demoProducts[1], "2026-06-06", 2, 4, true, 10, STATUS.paid),
    buildDemoSale(demoClients[2].id, demoProducts[2], "2026-05-25", 1, 3, false, 0, STATUS.late)
  ];

  clients = [...demoClients, ...clients];
  products = [...demoProducts, ...products];
  sales = [...demoSales, ...sales];
  installments = [
    ...demoSales.flatMap(createInstallments),
    ...installments
  ];

  saveState();
  renderApp();
  showToast("Dados demo adicionados.", "success");
}

function buildDemoSale(clientId, product, date, quantity, installmentCount, hasIncrease, increasePercent, status) {
  const totalValue = product.price * quantity;
  const finalValue = totalValue + (hasIncrease ? totalValue * increasePercent / 100 : 0);
  const installmentValue = finalValue / installmentCount;

  return {
    id: generateId("sale"),
    clientId,
    productId: product.id,
    productName: product.name,
    date,
    unitValue: product.price,
    quantity,
    totalValue,
    installmentsCount: installmentCount,
    hasIncrease,
    increasePercent,
    finalValue,
    installmentValue,
    status,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

/* -----------------------------
   Utilidades
----------------------------- */

function formatCurrency(value) {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

function formatDate(dateString) {
  if (!dateString) return "";
  const [year, month, day] = dateString.split("-");
  return `${day}/${month}/${year}`;
}

function toNumber(value) {
  const number = Number(String(value || "0").replace(",", "."));
  return Number.isFinite(number) ? number : 0;
}

function roundMoney(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

function normalizeText(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function normalizeSearch(value) {
  return normalizeText(value)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function maskCpf(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 11);

  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return digits.replace(/(\d{3})(\d+)/, "$1.$2");
  if (digits.length <= 9) return digits.replace(/(\d{3})(\d{3})(\d+)/, "$1.$2.$3");

  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
}

function whatsappLink(value) {
  const digits = String(value || "").replace(/\D/g, "");
  const withCountry = digits.startsWith("55") ? digits : `55${digits}`;
  return `https://wa.me/${withCountry}`;
}

function emptyState(title, description) {
  return `
    <div class="empty-state">
      <strong>${escapeHtml(title)}</strong>
      <span>${escapeHtml(description)}</span>
    </div>
  `;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function showToast(message, type = "success") {
  const toast = $("#toast");

  toast.textContent = message;
  toast.className = `toast ${type}`;

  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => {
    toast.classList.add("hidden");
  }, 3200);
}

/* Disponibiliza funções usadas em onclick do HTML renderizado */
window.openClientHistory = openClientHistory;
window.editClient = editClient;
window.deleteClient = deleteClient;
window.editProduct = editProduct;
window.deleteProduct = deleteProduct;
window.startSaleWithProduct = startSaleWithProduct;
window.editSale = editSale;
window.deleteSale = deleteSale;
window.updateSaleStatus = updateSaleStatus;
