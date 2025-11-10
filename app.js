// Simple logger
const logBox = document.getElementById("log");
const log = (...a) => {
  console.log(...a);
  logBox.textContent += a.map(x => (typeof x === "string" ? x : JSON.stringify(x))).join(" ") + "\n";
  logBox.scrollTop = logBox.scrollHeight;
};

/* ============================================================================
   OBSERVER PATTERN
   Subject: Restaurant | Observers: DeliveryAgent
   OO Concepts: Encapsulation (subscriber list), Polymorphism (update())
============================================================================ */
class Restaurant {
  #agents = [];
  constructor(name) { this.name = name; }

  subscribe(agent) { this.#agents.push(agent); log(`🧭 Agent subscribed: ${agent.name}`); }
  unsubscribe(agent) { this.#agents = this.#agents.filter(a => a !== agent); }

  placeOrder(order) {
    log(`🧾 New Order at ${this.name}: #${order.id} — ${order.items.join(", ")}`);
    this.notify(order);
  }

  notify(order) {
    this.#agents.forEach(a => a.update(this, order));
  }
}

class DeliveryAgent {
  constructor(name) { this.name = name; }
  update(restaurant, order) {
    log(`🔔 ${this.name} notified: Pickup from ${restaurant.name} — Order #${order.id}`);
  }
}

class Order {
  constructor(items) {
    this.id = Math.floor(Math.random() * 1e6);
    this.items = items;
    this.status = "PLACED";
  }
}

// UI - Observer
const restaurant = new Restaurant("SRU Canteen");
const agentName = document.getElementById("agentName");
document.getElementById("btnAddAgent").onclick = () => {
  const name = (agentName.value || "").trim();
  if (!name) { log("⚠️ Enter agent name"); return; }
  restaurant.subscribe(new DeliveryAgent(name));
  agentName.value = "";
};

const orderItems = document.getElementById("orderItems");
document.getElementById("btnNewOrder").onclick = () => {
  const items = (orderItems.value || "Paneer Roll").split(",").map(s => s.trim()).filter(Boolean);
  const order = new Order(items);
  restaurant.placeOrder(order);
};

/* ============================================================================
   STRATEGY PATTERN
   Context: DeliveryFeeService | Strategies: Standard, Express, FreeCoupon
   OO Concepts: Composition (context has strategy), Polymorphism (calc())
============================================================================ */
class DeliveryStrategy {
  calc({ distanceKm, subtotal }) { throw new Error("Implement in subclass"); }
}
class StandardDelivery extends DeliveryStrategy {
  calc({ distanceKm, subtotal }) {
    // base ₹25 + ₹5/km; free if subtotal >= 499
    if (subtotal >= 499) return 0;
    return 25 + 5 * Math.max(0, distanceKm);
  }
}
class ExpressDelivery extends DeliveryStrategy {
  calc({ distanceKm, subtotal }) {
    // base ₹45 + ₹8/km; no free threshold
    return 45 + 8 * Math.max(0, distanceKm);
  }
}
class FreeCouponDelivery extends DeliveryStrategy {
  calc() { return 0; } // coupon covers fee
}

class DeliveryFeeService {
  constructor(strategy) { this.strategy = strategy; }
  setStrategy(strategy) { this.strategy = strategy; }
  calculate(input) { return Math.round(this.strategy.calc(input)); }
}

// UI - Strategy
const subTotalEl = document.getElementById("subTotal");
const distanceEl = document.getElementById("distance");
const strategyEl = document.getElementById("strategy");
const feeService = new DeliveryFeeService(new StandardDelivery());

document.getElementById("btnCalcFee").onclick = () => {
  const subtotal = Number(subTotalEl.value || 0);
  const distanceKm = Number(distanceEl.value || 0);
  switch (strategyEl.value) {
    case "Standard": feeService.setStrategy(new StandardDelivery()); break;
    case "Express": feeService.setStrategy(new ExpressDelivery()); break;
    case "FreeCoupon": feeService.setStrategy(new FreeCouponDelivery()); break;
  }
  const fee = feeService.calculate({ subtotal, distanceKm });
  log(`🚚 Delivery fee (${strategyEl.value}) for ₹${subtotal}, ${distanceKm} km = ₹${fee}`);
};

/* ============================================================================
   COMMAND PATTERN
   Receiver: OrderService
   Commands: PlaceOrder, CancelOrder, TrackOrder
   Invoker: CommandInvoker (history + redo)
   OO Concepts: Encapsulation of requests, Decoupling sender/receiver
============================================================================ */
class OrderService {
  constructor() { this._orders = new Map(); }
  place(order) {
    this._orders.set(order.id, order);
    order.status = "PLACED";
    log(`✅ Order placed: #${order.id}`);
    return order.id;
  }
  cancel(orderId) {
    const o = this._orders.get(orderId);
    if (!o) return log(`❌ Cannot cancel #${orderId} — not found`);
    o.status = "CANCELLED";
    log(`🛑 Order cancelled: #${orderId}`);
  }
  track(orderId) {
    const o = this._orders.get(orderId);
    log(o ? `📍 Order #${orderId} status: ${o.status}` : `❓ Order #${orderId} not found`);
  }
  remove(orderId) { this._orders.delete(orderId); }
}

class Command {
  execute() {}
  undo() {}
}

class PlaceOrderCommand extends Command {
  constructor(svc, order) { super(); this.svc = svc; this.order = order; this.placedId = null; }
  execute() { this.placedId = this.svc.place(this.order); }
  undo() { if (this.placedId) { this.svc.cancel(this.placedId); } }
}

class CancelOrderCommand extends Command {
  constructor(svc, orderId, snapshotOrder = null) { 
    super(); this.svc = svc; this.orderId = orderId; this.snapshot = snapshotOrder;
  }
  execute() { this.svc.cancel(this.orderId); }
  undo() { 
    if (this.snapshot) { 
      this.svc.place(this.snapshot);
      log(`↩️ Undo cancel: re-placed #${this.snapshot.id}`);
    }
  }
}

class TrackOrderCommand extends Command {
  constructor(svc, orderId) { super(); this.svc = svc; this.orderId = orderId; }
  execute() { this.svc.track(this.orderId); }
  undo() { /* tracking has no side-effect; nothing to undo */ }
}

class CommandInvoker {
  constructor() { this.history = []; this.redoStack = []; }
  execute(cmd) { cmd.execute(); this.history.push(cmd); this.redoStack = []; }
  undo() { const c = this.history.pop(); if (c) { c.undo(); this.redoStack.push(c); } }
  redo() { const c = this.redoStack.pop(); if (c) { c.execute(); this.history.push(c); } }
}

// UI - Commands demo flow
const service = new OrderService();
const invoker = new CommandInvoker();
let currentOrder = new Order(["Veg Burger", "Fries"]);
let currentOrderId = null;

document.getElementById("cmdPlace").onclick = () => {
  currentOrder = new Order(["Veg Burger", "Fries"]); // fresh order each time
  const cmd = new PlaceOrderCommand(service, currentOrder);
  invoker.execute(cmd);
  currentOrderId = currentOrder.id;
};

document.getElementById("cmdCancel").onclick = () => {
  if (!currentOrderId) { log("⚠️ No current order to cancel. Place one first."); return; }
  // snapshot for undo
  const snapshot = JSON.parse(JSON.stringify(currentOrder));
  snapshot.__proto__ = Object.prototype;
  const cmd = new CancelOrderCommand(service, currentOrderId, Object.assign(new Order([]), snapshot));
  invoker.execute(cmd);
};

document.getElementById("cmdTrack").onclick = () => {
  if (!currentOrderId) { log("⚠️ No order id. Place one first."); return; }
  invoker.execute(new TrackOrderCommand(service, currentOrderId));
};

document.getElementById("cmdUndo").onclick = () => invoker.undo();
document.getElementById("cmdRedo").onclick = () => invoker.redo();

/* ============================================================================
   WHAT THIS SHOWS (to mention in your report):
   - Observer: Restaurant holds & notifies agents (encapsulation). Each agent's update() can vary (polymorphism).
   - Strategy: DeliveryFeeService composes a strategy object and can swap at runtime (composition + polymorphism).
   - Command: Actions are objects (execute/undo). Invoker holds history & redo (decoupling).
============================================================================ */
