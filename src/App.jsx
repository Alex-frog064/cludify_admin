import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { io } from "socket.io-client";
import "leaflet/dist/leaflet.css";

const DEFAULT_API_ORIGIN = "https://qualify-mo00.onrender.com";
const API_ORIGIN = (import.meta.env.VITE_API_ORIGIN || (import.meta.env.DEV ? "" : DEFAULT_API_ORIGIN)).replace(/\/$/, "");
const API_URL = import.meta.env.DEV ? "/api" : `${API_ORIGIN || DEFAULT_API_ORIGIN}/api`;
const NAV_ITEMS = [
  { id: "overview", label: "Resumen", icon: "grid" },
  { id: "clients", label: "Clientes", icon: "users" },
  { id: "caregivers", label: "Cuidadores", icon: "heart" },
  { id: "elders", label: "Adultos mayores", icon: "elder" },
  { id: "verification", label: "Verificaciones", icon: "shield" },
  { id: "payments", label: "Pagos", icon: "card" },
  { id: "availability", label: "Disponibles ahora", icon: "map" },
];
const STORAGE_KEY = "qualify-admin-demo-v1";
const EMPTY_DATA = { users: [], caregivers: [], elders: [], verifications: [], services: null };

const initialData = {
  users: [
    { id: 101, rol: "familiar", nombre: "Mariana Torres", correo: "mariana.torres@email.com", telefono: "999 214 6380", creado_en: "2026-11-28T15:22:00Z" },
    { id: 102, rol: "familiar", nombre: "Roberto Méndez", correo: "roberto.mendez@email.com", telefono: "999 802 1145", creado_en: "2026-11-24T11:10:00Z" },
    { id: 103, rol: "cuidador", nombre: "Laura Castillo", correo: "laura.castillo@email.com", telefono: "999 548 7092", creado_en: "2026-11-22T09:30:00Z" },
    { id: 104, rol: "cuidador", nombre: "Sofía Herrera", correo: "sofia.herrera@email.com", telefono: "999 301 4478", creado_en: "2026-11-19T13:40:00Z" },
    { id: 105, rol: "familiar", nombre: "Daniela Ríos", correo: "daniela.rios@email.com", telefono: "999 660 1284", creado_en: "2026-11-16T08:15:00Z" },
    { id: 106, rol: "cuidador", nombre: "Andrés Salazar", correo: "andres.salazar@email.com", telefono: "999 474 9082", creado_en: "2026-11-12T10:05:00Z" },
  ],
  caregivers: [
    { id: 201, usuario_id: 103, titulo: "Enfermería geriátrica", verificado: true, descripcion: "Acompañamiento y cuidado integral para adultos mayores.", anios_experiencia: 8, tarifa_hora: 180, especialidades: "Movilidad, Medicamentos, Alzheimer", disponible: true, cedula: "***4821", rfc: "****8902" },
    { id: 202, usuario_id: 104, titulo: "Gerontología", verificado: false, descripcion: "Atención amable y apoyo en las actividades del día a día.", anios_experiencia: 4, tarifa_hora: 150, especialidades: "Compañía, Preparación de alimentos", disponible: false, cedula: "***1726", rfc: "****5614" },
    { id: 203, usuario_id: 106, titulo: "Técnico en enfermería", verificado: false, descripcion: "Experiencia en cuidado en casa y asistencia personal.", anios_experiencia: 6, tarifa_hora: 165, especialidades: "Apoyo en higiene, Movilidad", disponible: true, cedula: "***9150", rfc: "****1037" },
  ],
  elders: [
    { id: 301, familiar_id: 101, nombre: "Elena Torres", nacimiento: "1948-06-14", condiciones: "Hipertensión controlada", notas: "Disfruta caminar por las mañanas." },
    { id: 302, familiar_id: 101, nombre: "Miguel Torres", nacimiento: "1943-02-02", condiciones: "Diabetes tipo 2", notas: "Medicamento después del desayuno." },
    { id: 303, familiar_id: 102, nombre: "Carmen Méndez", nacimiento: "1951-10-25", condiciones: "Artritis", notas: "Prefiere actividades tranquilas." },
    { id: 304, familiar_id: 105, nombre: "José Ríos", nacimiento: "1946-03-08", condiciones: "Sin condiciones registradas", notas: "" },
  ],
  verifications: [
    { id: 401, cuidador_id: 202, estado: "pendiente", documento_ine_url: "", selfie_url: "", cuidadores: null, usuarios: null },
  ],
  services: [
    { id: 501, cuidador_id: 201, total: 1800, comision: 180, estado: "completado", estado_pago: "pagado" },
    { id: 502, cuidador_id: 202, total: 900, comision: 90, estado: "completado", estado_pago: "liquidado" },
    { id: 503, cuidador_id: 201, total: 600, comision: 60, estado: "activo", estado_pago: "pendiente" },
  ],
  availableCaregivers: [
    {
      cuidador_id: 201,
      nombre: "Laura Castillo",
      titulo: "Enfermería geriátrica",
      descripcion: "Acompañamiento y cuidado integral para adultos mayores.",
      especialidades: "Movilidad, Medicamentos, Alzheimer",
      tarifa_hora: 180,
      anios_experiencia: 8,
      latitud: 20.967,
      longitud: -89.623,
      precision_metros: 200,
      direccion_formateada: "Centro, Mérida, Yucatán · Ubicación de demostración",
    },
  ],
};

function readDemoData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? { ...initialData, ...JSON.parse(saved) } : initialData;
  } catch {
    return initialData;
  }
}

async function apiRequest(path, token, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    method: options.method || "GET",
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  const text = await response.text();
  let result;
  try {
    result = text ? JSON.parse(text) : null;
  } catch {
    result = text;
  }
  if (!response.ok) {
    const detail = result?.error || result?.mensaje || result?.message || `Error HTTP ${response.status}`;
    throw new Error(detail);
  }
  return result;
}

function hasCoordinates(item) {
  return caregiverCoordinates(item) !== null;
}

function caregiverCoordinates(item) {
  const location = item.ubicacion || item.location || {};
  const latitudeValue = item.latitud ?? item.latitude ?? item.lat ?? location.latitud ?? location.latitude ?? location.lat;
  const longitudeValue = item.longitud ?? item.longitude ?? item.lng ?? location.longitud ?? location.longitude ?? location.lng;
  if (latitudeValue == null || longitudeValue == null) return null;
  const latitude = Number(latitudeValue);
  const longitude = Number(longitudeValue);
  return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
    ? [latitude, longitude]
    : null;
}

function Icon({ name, size = 18 }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    heart: <><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" /></>,
    elder: <><circle cx="12" cy="5" r="2.5" /><path d="M10 21v-5l-3 2 2-7a3 3 0 0 1 3-2h1l2 4 3 2-1 2-4-2-1-2v8M4 21h16" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z" /><path d="M9 3v15M15 6v15" /></>,
    wallet: <><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5Z" /><path d="M3 9h18" /><path d="M16 14h2" /></>,
    card: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20M6 15h4" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></>,
    trash: <><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5" /></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></>,
    refresh: <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2" /></>,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
    phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.2-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.8 2.1Z" />,
    sparkle: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" /><path d="m19 14 1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1L19 14Z" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.grid}</svg>;
}

function initials(name = "") {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();
}

function dateLabel(value) {
  if (!value) return "Sin fecha";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  return Number.isNaN(date.getTime()) ? "Sin fecha" : date.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
}

function formatMoney(value) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(value);
}

function numericAmount(value) {
  if (value === null || value === undefined || value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

function netServiceAmount(service) {
  const total = numericAmount(service.total);
  return total === null ? null : total - (numericAmount(service.comision) ?? 0);
}

function summarizePayments(services, caregiverId) {
  if (!Array.isArray(services)) return null;
  const relevantServices = services.filter((service) =>
    service.estado !== "cancelado"
    && (caregiverId == null || String(service.cuidador_id) === String(caregiverId)),
  );
  const pendingServices = relevantServices.filter((service) => service.estado_pago === "pendiente");
  const paidServices = relevantServices.filter((service) => ["pagado", "liquidado"].includes(service.estado_pago));
  const sum = (items, getAmount) => items.reduce((total, item) => {
    const amount = getAmount(item);
    return amount === null ? total : total + Math.round(amount * 100);
  }, 0) / 100;

  return {
    pendingCount: pendingServices.length,
    pendingAmount: sum(pendingServices, netServiceAmount),
    netEarned: sum(paidServices, netServiceAmount),
    companyEarned: sum(paidServices, (service) => numericAmount(service.comision)),
  };
}

function normalizeAdminPaymentSummary(summary, services) {
  if (summary && typeof summary === "object") {
    const totals = summary.totales || summary;
    const caregivers = Array.isArray(summary.acumulado_cuidadores) ? summary.acumulado_cuidadores
      : Array.isArray(summary.cuidadores) ? summary.cuidadores
      : Array.isArray(summary.por_cuidador) ? summary.por_cuidador
      : [];
    const pagos = Array.isArray(summary.pagos) ? summary.pagos : [];
    const sumPagos = (pick) => pagos.reduce((acc, p) => acc + Math.round((numericAmount(pick(p)) ?? 0) * 100), 0) / 100;
    const pendingFromPagos = sumPagos((p) => (p.estado_pago === "pendiente" ? (p.monto_cuidador ?? (numericAmount(p.total) != null ? numericAmount(p.total) - (numericAmount(p.monto_plataforma) ?? numericAmount(p.comision) ?? 0) : null)) : 0));
    const commissionFromPagos = sumPagos((p) => (p.monto_plataforma ?? p.comision));
    return {
      source: "api",
      nextPaymentDate: summary.proximo_pago_fecha || summary.fecha_proximo_pago || summary.proximo_martes || null,
      pendingAmount: numericAmount(totals.por_liquidar ?? totals.total_por_cobrar ?? totals.pendiente ?? totals.monto_pendiente ?? totals.en_proceso) ?? pendingFromPagos,
      liquidatedAmount: numericAmount(totals.total_liquidado ?? totals.liquidado ?? totals.monto_liquidado ?? totals.total_cobrado) ?? 0,
      companyCommission: numericAmount(totals.comision_total ?? totals.total_comisiones ?? totals.comisiones ?? totals.ganancia_empresa ?? totals.monto_plataforma) ?? commissionFromPagos,
      inProcessAmount: numericAmount(totals.en_proceso) ?? pendingFromPagos,
      commissionRate: numericAmount(summary.porcentaje_comision ?? totals.porcentaje_comision ?? 5) ?? 5,
      caregivers,
      servicesCount: pagos.length || (numericAmount(totals.total_servicios) ?? null),
    };
  }
  const local = summarizePayments(services) || { pendingAmount: 0, netEarned: 0, pendingCount: 0, companyEarned: 0 };
  return {
    source: Array.isArray(services) ? "local" : "none",
    nextPaymentDate: null,
    pendingAmount: local.pendingAmount,
    liquidatedAmount: local.netEarned,
    companyCommission: local.companyEarned || 0,
    inProcessAmount: local.pendingAmount,
    commissionRate: 5,
    caregivers: [],
    servicesCount: Array.isArray(services) ? services.filter((s) => s.estado !== "cancelado").length : null,
  };
}

function emptyUser(name = "", email = "") {
  return { id: null, nombre: name, correo: email, telefono: "", creado_en: null, rol: "admin" };
}

export default function App() {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("qualify-admin-session") || "null"); } catch { return null; }
  });
  const [data, setData] = useState(() => {
    try {
      const savedSession = JSON.parse(sessionStorage.getItem("qualify-admin-session") || "null");
      return savedSession?.mode === "api" ? EMPTY_DATA : readDemoData();
    } catch {
      return readDemoData();
    }
  });
  const [availableCaregivers, setAvailableCaregivers] = useState(() => {
    try {
      const savedSession = JSON.parse(sessionStorage.getItem("qualify-admin-session") || "null");
      return savedSession?.mode === "api" ? [] : readDemoData().availableCaregivers || [];
    } catch {
      return [];
    }
  });
  const [mapLoading, setMapLoading] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("qualify-admin-session") || "null")?.mode === "api"; } catch { return false; }
  });
  const [mapRefreshing, setMapRefreshing] = useState(false);
  const [mapError, setMapError] = useState("");
  const [socketConnected, setSocketConnected] = useState(false);
  const [activePage, setActivePage] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("qualify-admin-session") || "null")?.scope === "locations" ? "availability" : "overview"; } catch { return "overview"; }
  });
  const [activeUser, setActiveUser] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("qualify-admin-session") || "null")?.user || null; } catch { return null; }
  });
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [availabilityUpdating, setAvailabilityUpdating] = useState(false);
  const [verificationUpdating, setVerificationUpdating] = useState(false);
  const [paymentSummary, setPaymentSummary] = useState(null);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [paymentsData, setPaymentsData] = useState({
    totales: { total_cobrado: 0, comision_total: 0, por_liquidar: 0, en_proceso: 0 },
    pagos: [],
  });
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const refreshAvailableRef = useRef(null);

  const users = data.users || [];
  const caregivers = data.caregivers || [];
  const elders = data.elders || [];
  const pendingVerifications = (data.verifications || []).filter((item) => item.estado === "pendiente");
  const clients = users.filter((user) => user.rol === "familiar" || user.rol === "cliente");

  useEffect(() => {
    if (!session) return;
    if (session.mode === "demo") {
      setData(readDemoData());
      return;
    }
    if (session.scope === "locations") {
      setData(EMPTY_DATA);
      return;
    }
    setData(EMPTY_DATA);
    let cancelled = false;
    const paths = [
      ["users", "/usuarios", "usuarios"],
      ["caregivers", "/cuidadores", "cuidadores"],
      ["elders", "/abuelos", "adultos mayores"],
      ["verifications", "/verificacion/pendientes", "verificaciones"],
      ["services", "/servicios", "servicios y pagos"],
    ];
    Promise.all(paths.map(async ([key, path, label]) => {
      try {
        return [key, label, await apiRequest(path, session.token)];
      } catch (error) {
        return [key, label, error];
      }
    })).then((results) => {
      if (cancelled) return;
      const loaded = {};
      const errors = [];
      for (const [key, label, result] of results) {
        if (result instanceof Error) errors.push(`${label}: ${result.message}`);
        else if (Array.isArray(result)) loaded[key] = result;
        else errors.push(`${label}: la API devolvió una respuesta con formato inesperado.`);
      }
      setData((current) => ({ ...current, ...loaded }));
      if (errors.length) setNotice({ type: "warning", text: `Algunos datos no están disponibles para este usuario: ${errors.join(" · ")}` });
    });
    return () => { cancelled = true; };
  }, [session]);

  useEffect(() => {
    if (!session || session.mode !== "api" || session.scope === "locations") {
      setPaymentSummary(null);
      setPaymentBusy(false);
      return undefined;
    }
    if (activePage !== "payments" && activePage !== "overview" && activePage !== "caregivers") return undefined;

    let cancelled = false;
    setPaymentBusy(true);
    apiRequest("/pagos/admin/resumen", session.token)
      .then((result) => { if (!cancelled) setPaymentSummary(result && typeof result === "object" ? result : null); })
      .catch((error) => { if (!cancelled) notify("warning", `No se pudo cargar el resumen de pagos: ${error.message}`); })
      .finally(() => { if (!cancelled) setPaymentBusy(false); });

    return () => { cancelled = true; };
  }, [session, activePage]);

  useEffect(() => {
    if (!session || session.mode !== "api") {
      setAvailableCaregivers(session?.mode === "demo" ? readDemoData().availableCaregivers || [] : []);
      setMapLoading(false);
      setMapRefreshing(false);
      setMapError("");
      setSocketConnected(false);
      return undefined;
    }
    if (activePage !== "availability" && activePage !== "caregivers") {
      setSocketConnected(false);
      setMapLoading(false);
      setMapRefreshing(false);
      return undefined;
    }

    let cancelled = false;
    let requestInFlight = false;
    let firstLoad = true;
    const refresh = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      setMapRefreshing(true);
      if (firstLoad) {
        setMapLoading(true);
        setMapError("");
      }
      try {
        const result = await apiRequest("/cuidadores/mapa", session.token);
        if (!Array.isArray(result)) throw new Error("La API devolvió un formato de mapa no válido.");
        const available = result.filter((caregiver) => caregiver && caregiver.disponible !== false);
        if (!cancelled) {
          setAvailableCaregivers(available);
          setMapError("");
        }
      } catch (error) {
        if (!cancelled) {
          setAvailableCaregivers([]);
          setMapError(error.message);
        }
      } finally {
        requestInFlight = false;
        firstLoad = false;
        if (!cancelled) {
          setMapLoading(false);
          setMapRefreshing(false);
        }
      }
    };

    refreshAvailableRef.current = refresh;
    refresh();
    const refreshTimer = window.setInterval(refresh, 15_000);
    let socket;
    if (session.token) {
      socket = io(API_ORIGIN || undefined, {
        auth: { token: session.token },
        transports: ["websocket", "polling"],
      });
      socket.on("connect", () => { if (!cancelled) setSocketConnected(true); });
      socket.on("disconnect", () => { if (!cancelled) setSocketConnected(false); });
      socket.on("connect_error", () => { if (!cancelled) setSocketConnected(false); });
      socket.on("ubicacion_cuidador_libre", refresh);
    }

    return () => {
      cancelled = true;
      window.clearInterval(refreshTimer);
      socket?.disconnect();
      refreshAvailableRef.current = null;
    };
  }, [session, activePage]);

  const activityUsers = useMemo(() => [...users].sort((a, b) => new Date(b.creado_en || 0) - new Date(a.creado_en || 0)).slice(0, 5), [users]);
  const currentTitle = NAV_ITEMS.find((item) => item.id === activePage)?.label || "Resumen";
  const caregiverOwner = (caregiverId) => {
    const caregiver = caregivers.find((item) => String(item.id) === String(caregiverId));
    return users.find((user) => String(user.id) === String(caregiver?.usuario_id));
  };
  const caregiverForUser = (userId) => caregivers.find((item) => String(item.usuario_id) === String(userId));

  function notify(type, text) {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 6000);
  }

  async function login(email, password, forceDemo = false) {
    setBusy(true);
    setNotice(null);
    if (forceDemo) {
      const user = emptyUser(email.split("@")[0] || "Administrador", email);
      const next = { mode: "demo", user };
      setSession(next);
      setActiveUser(user);
      sessionStorage.setItem("qualify-admin-session", JSON.stringify(next));
      setData(readDemoData());
      setAvailableCaregivers(readDemoData().availableCaregivers || []);
      setMapError("");
      setActivePage("overview");
      setBusy(false);
      notify("info", "Sesión de demostración iniciada. Los cambios se guardarán solo en este navegador.");
      return;
    }
    try {
      const result = await apiRequest("/auth/login", null, { method: "POST", body: { correo: email, password } });
      if (!result?.token || !result?.usuario) throw new Error("La respuesta de inicio de sesión no contiene token y usuario.");
      const next = { mode: "api", token: result.token, user: result.usuario };
      sessionStorage.setItem("qualify-admin-session", JSON.stringify(next));
      setSession(next);
      setActiveUser(result.usuario);
      setData(EMPTY_DATA);
      setAvailableCaregivers([]);
      setMapLoading(true);
      setMapError("");
      setActivePage("overview");
      notify("success", `Sesión iniciada con la API como ${result.usuario.nombre || result.usuario.correo}.`);
    } catch (error) {
      const user = emptyUser(email.split("@")[0] || "Administrador", email);
      const next = { mode: "demo", user };
      sessionStorage.setItem("qualify-admin-session", JSON.stringify(next));
      setSession(next);
      setActiveUser(user);
      setData(readDemoData());
      setAvailableCaregivers(readDemoData().availableCaregivers || []);
      setMapLoading(false);
      setMapError("");
      setActivePage("overview");
      notify("warning", `No fue posible validar la cuenta con la API (${error.message}). Entraste en modo demostración; ningún cambio se enviará al servidor.`);
    } finally {
      setBusy(false);
    }
  }

  function loginWithLocationToken(token) {
    const value = token.trim();
    if (!value) return;
    const user = { nombre: "Acceso temporal", correo: "", rol: "ubicaciones" };
    const next = { mode: "api", scope: "locations", token: value, user };
    sessionStorage.setItem("qualify-admin-session", JSON.stringify(next));
    setSession(next);
    setActiveUser(user);
    setData(EMPTY_DATA);
    setAvailableCaregivers([]);
    setMapLoading(true);
    setMapError("");
    setActivePage("availability");
    notify("info", "El token se usa solo en esta sesión para consultar el mapa de cuidadores.");
  }

  function logout() {
    sessionStorage.removeItem("qualify-admin-session");
    setSession(null);
    setActiveUser(null);
    setSelected(null);
    setEditing(null);
    setActivePage("overview");
  }

  function persistDemo(next) {
    setData(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return true;
    } catch {
      notify("warning", "No se pudieron guardar los cambios demo en el navegador.");
      return false;
    }
  }

  async function saveRecord(kind, values, record) {
    const isNew = !record?.id;
    const currentData = { ...data };
    const userValues = { nombre: values.nombre, correo: values.correo, telefono: values.telefono };
    if (session.mode === "demo") {
      if (kind === "user" || kind === "caregiver") {
        const userId = kind === "user" ? record.id : record.usuario_id;
        const nextUsers = isNew
          ? [...users, { id: Date.now(), rol: values.rol || "familiar", ...userValues, creado_en: new Date().toISOString() }]
          : users.map((user) => String(user.id) === String(userId) ? { ...user, ...userValues } : user);
        let nextCaregivers = caregivers;
        if (kind === "caregiver" && record.id) {
          nextCaregivers = caregivers.map((item) => String(item.id) === String(record.id) ? { ...item, ...values } : item);
        }
        persistDemo({ ...currentData, users: nextUsers, caregivers: nextCaregivers });
      } else {
        const nextElders = isNew
          ? [...elders, { ...values, id: Date.now(), familiar_id: Number(values.familiar_id) }]
          : elders.map((item) => String(item.id) === String(record.id) ? { ...item, ...values } : item);
        persistDemo({ ...currentData, elders: nextElders });
      }
      setEditing(null);
      setSelected(null);
      notify("success", "Cambios guardados en la demostración.");
      return;
    }

    try {
      if (kind === "caregiver") {
        const updatedCaregiver = await apiRequest(`/cuidadores/${record.id}`, session.token, {
          method: "PUT",
          body: {
            cedula: values.cedula,
            titulo: values.titulo,
            rfc: values.rfc,
            verificado: values.verificado,
            descripcion: values.descripcion,
            anios_experiencia: Number(values.anios_experiencia),
            tarifa_hora: Number(values.tarifa_hora),
            especialidades: values.especialidades,
          },
        });
        setData((current) => ({
          ...current,
          caregivers: current.caregivers.map((item) => item.id === record.id ? { ...item, ...updatedCaregiver } : item),
        }));
        let updatedUser;
        try {
          updatedUser = await apiRequest(`/usuarios/${record.usuario_id}`, session.token, { method: "PUT", body: userValues });
        } catch (error) {
          setEditing(null);
          setSelected(null);
          notify("warning", `El perfil profesional se guardó, pero los datos de cuenta no: ${error.message}`);
          return;
        }
        setData((current) => ({
          ...current,
          users: current.users.map((user) => user.id === record.usuario_id ? { ...user, ...updatedUser } : user),
        }));
      } else if (kind === "user") {
        const updatedUser = await apiRequest(`/usuarios/${record.id}`, session.token, { method: "PUT", body: userValues });
        setData((current) => ({
          ...current,
          users: current.users.map((user) => user.id === record.id ? { ...user, ...updatedUser } : user),
        }));
      } else {
        const elderValues = {
          ...(isNew ? { familiar_id: Number(values.familiar_id) } : {}),
          nombre: values.nombre,
          nacimiento: values.nacimiento || null,
          condiciones: values.condiciones,
          notas: values.notas,
        };
        const updatedElder = await apiRequest(isNew ? "/abuelos" : `/abuelos/${record.id}`, session.token, {
          method: isNew ? "POST" : "PUT",
          body: elderValues,
        });
        setData((current) => ({
          ...current,
          elders: isNew
            ? [...current.elders, updatedElder]
            : current.elders.map((item) => item.id === record.id ? { ...item, ...updatedElder } : item),
        }));
      }
      setEditing(null);
      setSelected(null);
      notify("success", "Cambios guardados en el servidor.");
    } catch (error) {
      notify("error", `No se guardaron los cambios: ${error.message}`);
    }
  }

  async function toggleCaregiverAvailability(caregiver) {
    if (availabilityUpdating) return;
    const nextAvailability = !caregiver.disponible;
    setAvailabilityUpdating(true);
    try {
      if (session.mode === "demo") {
        const demoLocations = (data.availableCaregivers || []).map((item) => String(item.cuidador_id) === String(caregiver.id)
          ? { ...item, disponible: nextAvailability }
          : item);
        const saved = persistDemo({
          ...data,
          caregivers: caregivers.map((item) => String(item.id) === String(caregiver.id)
            ? { ...item, disponible: nextAvailability, disponible_desde: nextAvailability ? new Date().toISOString() : null }
            : item),
          availableCaregivers: demoLocations,
        });
        setAvailableCaregivers(demoLocations);
        if (!saved) return;
      } else {
        const updated = await apiRequest(`/cuidadores/${caregiver.id}/disponible`, session.token, {
          method: "PUT",
          body: { disponible: nextAvailability },
        });
        if (String(updated?.id) !== String(caregiver.id) || updated.disponible !== nextAvailability) {
          throw new Error("La API devolvió una respuesta de disponibilidad no válida.");
        }
        setData((current) => ({
          ...current,
          caregivers: current.caregivers.map((item) => String(item.id) === String(caregiver.id) ? { ...item, ...updated } : item),
        }));
        if (!updated.disponible) {
          setAvailableCaregivers((current) => current.filter((item) => String(item.cuidador_id) !== String(caregiver.id)));
        }
        if (nextAvailability) refreshAvailableRef.current?.();
      }
      notify("success", nextAvailability
        ? "Disponibilidad activada. El cuidador ya aparece como activo; el mapa usará su última ubicación conocida si aún no reporta GPS."
        : "Disponibilidad desactivada.");
    } catch (error) {
      notify("error", `No se pudo actualizar la disponibilidad: ${error.message}`);
    } finally {
      setAvailabilityUpdating(false);
    }
  }

  async function deleteRecord(kind, record) {
    const label = kind === "elder" ? record.nombre : record.nombre || caregiverOwner(record.id)?.nombre;
    if (!window.confirm(`¿Eliminar ${label || "este registro"}? Esta acción no se puede deshacer.`)) return;
    try {
      if (session.mode === "demo") {
        if (kind === "elder") persistDemo({ ...data, elders: elders.filter((item) => item.id !== record.id) });
        else if (kind === "caregiver") {
          const userId = record.usuario_id;
          persistDemo({
            ...data,
            users: users.filter((item) => item.id !== userId),
            caregivers: caregivers.filter((item) => item.id !== record.id),
            verifications: data.verifications.filter((item) => item.cuidador_id !== record.id),
            availableCaregivers: (data.availableCaregivers || []).filter((item) => item.cuidador_id !== record.id),
          });
          setAvailableCaregivers((current) => current.filter((item) => item.cuidador_id !== record.id));
        } else {
          const userId = record.id;
          const caregiver = caregiverForUser(userId);
          persistDemo({
            ...data,
            users: users.filter((item) => item.id !== userId),
            caregivers: caregivers.filter((item) => item.usuario_id !== userId),
            elders: elders.filter((item) => item.familiar_id !== userId),
            verifications: data.verifications.filter((item) => item.cuidador_id !== caregiver?.id),
            availableCaregivers: (data.availableCaregivers || []).filter((item) => item.cuidador_id !== caregiver?.id),
          });
          if (caregiver) setAvailableCaregivers((current) => current.filter((item) => item.cuidador_id !== caregiver.id));
        }
      } else if (kind === "elder") {
        await apiRequest(`/abuelos/${record.id}`, session.token, { method: "DELETE" });
        setData((current) => ({ ...current, elders: current.elders.filter((item) => item.id !== record.id) }));
      } else if (kind === "caregiver") {
        await apiRequest(`/usuarios/${record.usuario_id}`, session.token, { method: "DELETE" });
        setData((current) => ({
          ...current,
          users: current.users.filter((item) => item.id !== record.usuario_id),
          caregivers: current.caregivers.filter((item) => item.id !== record.id),
          verifications: current.verifications.filter((item) => item.cuidador_id !== record.id),
        }));
        setAvailableCaregivers((current) => current.filter((item) => item.cuidador_id !== record.id));
      } else {
        await apiRequest(`/usuarios/${record.id}`, session.token, { method: "DELETE" });
        setData((current) => ({
          ...current,
          users: current.users.filter((item) => item.id !== record.id),
          caregivers: current.caregivers.filter((item) => item.usuario_id !== record.id),
          elders: current.elders.filter((item) => item.familiar_id !== record.id),
        }));
        const caregiver = caregiverForUser(record.id);
        if (caregiver) setAvailableCaregivers((current) => current.filter((item) => item.cuidador_id !== caregiver.id));
      }
      setSelected(null);
      notify("success", session.mode === "demo" ? "Registro eliminado de la demostración." : "Registro eliminado en el servidor.");
    } catch (error) {
      notify("error", `No se pudo eliminar: ${error.message}`);
    }
  }

  async function reviewVerification(item, status) {
    const reason = status === "rechazado" ? window.prompt("Motivo del rechazo (opcional):") || "" : "";
    try {
      if (session.mode === "demo") {
        persistDemo({
          ...data,
          verifications: data.verifications.map((verification) => verification.id === item.id ? { ...verification, estado: status, motivo_rechazo: reason, revisado_en: new Date().toISOString() } : verification),
          caregivers: data.caregivers.map((caregiver) => caregiver.id === item.cuidador_id ? { ...caregiver, verificado: status === "aprobado" } : caregiver),
        });
      } else {
        await apiRequest("/verificacion/revisar", session.token, {
          method: "POST",
          body: { verificacion_id: item.id, estado: status, ...(reason ? { motivo_rechazo: reason } : {}) },
        });
        setData((current) => ({
          ...current,
          verifications: current.verifications.map((verification) => verification.id === item.id ? { ...verification, estado: status } : verification),
          caregivers: current.caregivers.map((caregiver) => caregiver.id === item.cuidador_id ? { ...caregiver, verificado: status === "aprobado" } : caregiver),
        }));
      }
      notify("success", status === "aprobado" ? "Verificación aprobada." : "Verificación rechazada.");
    } catch (error) {
      notify("error", `No se pudo actualizar la verificación: ${error.message}`);
    }
  }

  async function verifyCaregiverWithoutRequest(caregiver) {
    if (verificationUpdating) return;
    const name = caregiverOwner(caregiver.id)?.nombre || "este cuidador";
    if (!window.confirm(`¿Marcar como verificado a ${name} sin una solicitud pendiente?`)) return;
    setVerificationUpdating(true);
    try {
      if (session.mode === "demo") {
        const saved = persistDemo({
          ...data,
          caregivers: data.caregivers.map((profile) => String(profile.id) === String(caregiver.id)
            ? { ...profile, verificado: true }
            : profile),
        });
        if (!saved) return;
      } else {
        const updatedCaregiver = await apiRequest(`/cuidadores/${caregiver.id}`, session.token, {
          method: "PUT",
          body: { verificado: true },
        });
        if (String(updatedCaregiver?.id) !== String(caregiver.id) || updatedCaregiver.verificado !== true) {
          throw new Error("La API no confirmó la verificación del perfil.");
        }
        setData((current) => ({
          ...current,
          caregivers: current.caregivers.map((profile) => String(profile.id) === String(caregiver.id)
            ? { ...profile, ...updatedCaregiver }
            : profile),
        }));
      }
      notify("success", "Perfil marcado como verificado.");
    } catch (error) {
      notify("error", `No se pudo verificar el perfil: ${error.message}`);
    } finally {
      setVerificationUpdating(false);
    }
  }

  async function liquidateCaregiverPayments(caregiverId, name) {
    if (session.mode !== "api") {
      notify("info", "La liquidación real solo está disponible con la API conectada.");
      return;
    }
    if (!window.confirm(`¿Liquidar los servicios pagados de ${name || "este cuidador"}?`)) return;
    try {
      const liquidacion = await apiRequest(`/pagos/admin/liquidar-cuidador/${caregiverId}`, session.token, { method: "POST" });
      const result = await apiRequest("/pagos/admin/resumen", session.token);
      setPaymentSummary(result && typeof result === "object" ? result : null);
      if (result && typeof result === "object") setPaymentsData(result);
      const cantidad = liquidacion?.servicios_liquidados || 0;
      const monto = liquidacion?.monto_liquidado || 0;
      notify(
        "success",
        cantidad > 0
          ? `Liquidación lista: ${cantidad} servicio(s) por ${formatMoney(monto)}.`
          : "No había servicios pagados por liquidar."
      );
    } catch (error) {
      notify("error", `No se pudo liquidar: ${error.message}`);
    }
  }

  async function syncPayments() {
    if (session.mode !== "api") {
      notify("info", "La automatización de pagos solo está disponible con la API conectada.");
      return;
    }
    setPaymentsLoading(true);
    try {
      const res = await apiRequest("/pagos/admin/sincronizar", session.token, { method: "POST" });
      const result = await apiRequest("/pagos/admin/resumen", session.token);
      if (result && typeof result === "object") {
        setPaymentSummary(result);
        setPaymentsData(result);
      }
      const ciclo = res?.resultado || {};
      notify("success", `Sincronización lista: ${ciclo.sincronizados || 0} pagos actualizados, ${ciclo.liquidados || 0} liquidados.`);
    } catch (error) {
      notify("error", `No se pudo sincronizar: ${error.message}`);
    } finally {
      setPaymentsLoading(false);
    }
  }

  function refreshLiveCaregivers() {
    if (session.mode === "api") refreshAvailableRef.current?.();
    else notify("info", "Las ubicaciones del modo demo son de ejemplo.");
  }

  const filteredUsers = (list) => list.filter((user) => `${user.nombre} ${user.correo} ${user.telefono || ""}`.toLowerCase().includes(query.toLowerCase()));
  const openUser = (user) => setSelected({ kind: "user", record: user });
  const openCaregiver = (caregiver) => {
    setSelected({ kind: "caregiver", record: caregiver });
    if (activePage === "caregivers") refreshAvailableRef.current?.();
  };
  const openElder = (elder) => setSelected({ kind: "elder", record: elder });
  const paymentsView = normalizeAdminPaymentSummary(paymentSummary, data.services);

  if (!session) return <Login onLogin={login} onTokenLogin={loginWithLocationToken} busy={busy} />;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand"><div className="brand-mark"><Icon name="sparkle" size={19} /></div><span>qualify<span className="brand-dot">.</span></span></div>
        <div className="workspace-label">ADMINISTRACIÓN</div>
        <nav className="nav-list" aria-label="Navegación principal">
          {NAV_ITEMS.map((item) => (
            <button key={item.id} className={`nav-item ${activePage === item.id ? "nav-active" : ""}`} onClick={() => { setActivePage(item.id); setMobileNav(false); setQuery(""); }}>
              <Icon name={item.icon} size={18} /><span>{item.label}</span>
              {item.id === "verification" && pendingVerifications.length > 0 && <span className="nav-count">{pendingVerifications.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><Icon name="sparkle" size={17} /></div><p>Un cuidado mejor empieza aquí.</p><span>Administra la comunidad Qualify.</span></div>
          <button className="profile-button" onClick={logout}>
            <div className="avatar avatar-small">{initials(activeUser?.nombre || activeUser?.correo || "AD")}</div>
            <span className="profile-meta"><strong>{activeUser?.nombre || activeUser?.correo || "Administrador"}</strong><small>{session.mode === "demo" ? "Modo demostración" : (activeUser?.rol || "Cuenta conectada")}</small></span>
            <Icon name="logout" size={17} />
          </button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Abrir menú" onClick={() => setMobileNav(!mobileNav)}><Icon name="menu" /></button>
          <div className="breadcrumb">Qualify <span>/</span> <strong>{currentTitle}</strong></div>
          <div className="topbar-actions">
            <span className={`connection-pill ${session.mode === "demo" ? "demo-pill" : ""}`}><span className="connection-dot" />{session.mode === "demo" ? "Modo demo" : "API conectada"}</span>
            <button className="icon-button notification-button" aria-label="Verificaciones pendientes" onClick={() => setActivePage("verification")}><Icon name="bell" size={18} />{pendingVerifications.length > 0 && <i />}</button>
            <div className="avatar avatar-top">{initials(activeUser?.nombre || activeUser?.correo || "AD")}</div>
          </div>
        </header>

        {session.mode === "demo" && <div className="demo-banner"><span><Icon name="sparkle" size={16} /> Estás viendo datos de demostración. Las modificaciones se guardan solo en este navegador.</span><button onClick={logout}>Cerrar sesión <Icon name="chevron" size={14} /></button></div>}
        {notice && <div className={`notice notice-${notice.type}`} role="status"><span>{notice.text}</span><button aria-label="Cerrar aviso" onClick={() => setNotice(null)}><Icon name="close" size={15} /></button></div>}

        <div className="page-content">
          {activePage === "overview" && <Overview
            users={users} clients={clients} caregivers={caregivers} elders={elders} pending={pendingVerifications} services={data.services} paymentSummary={paymentsView}
            recent={activityUsers} caregiverOwner={caregiverOwner} onUserClick={openUser} onCaregiverClick={openCaregiver}
            onNavigate={setActivePage}
          />}
          {activePage === "clients" && <UserDirectory
            title="Clientes" description="Consulta las cuentas familiares y las personas mayores registradas."
            list={filteredUsers(clients)} emptyText="No hay clientes que coincidan con la búsqueda."
            onSelect={openUser} onEdit={(user) => setEditing({ kind: "user", record: user })} onDelete={(user) => deleteRecord("user", user)}
            query={query} setQuery={setQuery} elders={elders}
          />}
          {activePage === "caregivers" && <CaregiverDirectory
            caregivers={caregivers.filter((item) => {
              const owner = caregiverOwner(item.id);
              return `${owner?.nombre || ""} ${owner?.correo || ""} ${item.titulo || ""}`.toLowerCase().includes(query.toLowerCase());
            })}
            services={data.services}
            caregiverOwner={caregiverOwner} query={query} setQuery={setQuery} onSelect={openCaregiver}
            onEdit={(item) => setEditing({ kind: "caregiver", record: item })} onDelete={(item) => deleteRecord("caregiver", item)}
            onToggleAvailability={toggleCaregiverAvailability} availabilityUpdating={availabilityUpdating}
          />}
          {activePage === "elders" && <ElderDirectory elders={elders} users={users} onSelect={openElder} onEdit={(item) => setEditing({ kind: "elder", record: item })} onDelete={(item) => deleteRecord("elder", item)} onAdd={() => setEditing({ kind: "elder", record: null })} />}
          {activePage === "verification" && <VerificationPage
            items={data.verifications || []} caregiverOwner={caregiverOwner} caregivers={caregivers}
            onReview={reviewVerification} onVerifyCaregiver={verifyCaregiverWithoutRequest}
            verificationUpdating={verificationUpdating} onSelect={openCaregiver}
          />}
          {activePage === "payments" && (
            <PaymentsPage
              data={paymentsData}
              loading={paymentsLoading}
              onRefresh={async () => {
                if (!session || session.mode !== "api") return;
                setPaymentsLoading(true);
                try {
                  const res = await apiRequest("/pagos/admin/resumen", session.token);
                  if (res) setPaymentsData(res);
                } catch (e) {
                  notify("error", e.message);
                } finally {
                  setPaymentsLoading(false);
                }
              }}
              onSync={syncPayments}
              onChangeState={async (servicioId, estado_pago) => {
                if (!session || session.mode !== "api") return;
                try {
                  await apiRequest(`/pagos/admin/${servicioId}/estado`, session.token, {
                    method: "PUT",
                    body: { estado_pago },
                  });
                  notify("success", `Pago #${servicioId} marcado como ${estado_pago}`);
                  const res = await apiRequest("/pagos/admin/resumen", session.token);
                  if (res) setPaymentsData(res);
                } catch (e) {
                  notify("error", e.message);
                }
              }}
              onLiquidarCuidador={liquidateCaregiverPayments}
            />
          )}
          {activePage === "admins" && (
            <AdminsPage
              admins={users.filter((u) => u.rol === "admin")}
              onCreateAdmin={async (payload) => {
                if (!session || session.mode !== "api") {
                  notify("warning", "Inicia sesión conectado al servidor para crear administradores.");
                  return false;
                }
                const created = await apiRequest("/usuarios/admin", session.token, {
                  method: "POST",
                  body: payload,
                });
                setData((current) => ({ ...current, users: [created, ...(current.users || [])] }));
                notify("success", `Administrador ${created.nombre} creado.`);
                return true;
              }}
            />
          )}
          {activePage === "availability" && <AvailabilityPage
            caregivers={availableCaregivers} query={query} setQuery={setQuery}
            demoMode={session.mode === "demo"} loading={mapLoading} refreshing={mapRefreshing}
            error={mapError} socketConnected={socketConnected} onRefresh={refreshLiveCaregivers}
          />}
        </div>
        <footer className="footer">Qualify Admin <span>·</span> Gestión de comunidad <span className="footer-right">Hecho con cuidado <span>♥</span></span></footer>
      </main>

      {selected && <DetailPanel
        selected={selected} users={users} caregivers={caregivers} elders={elders} caregiverOwner={caregiverOwner} caregiverForUser={caregiverForUser}
        availableCaregivers={availableCaregivers} mapLoading={mapLoading} mapError={mapError}
        onClose={() => setSelected(null)} onEdit={(kind, record) => setEditing({ kind, record })}
        onDelete={(kind, record) => deleteRecord(kind, record)} onSelectElder={openElder} onSelectUser={openUser}
      />}
      {editing && <EditModal
        kind={editing.kind} record={editing.record} users={users} caregivers={caregivers}
        onClose={() => setEditing(null)} onSave={(values) => saveRecord(editing.kind, values, editing.record)}
      />}
    </div>
  );
}

function Login({ onLogin, onTokenLogin, busy }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState("");
  const [showTokenForm, setShowTokenForm] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  function submit(event) {
    event.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Ingresa tu correo y contraseña para continuar.");
      return;
    }
    onLogin(email.trim(), password);
  }

  function submitToken(event) {
    event.preventDefault();
    if (!token.trim()) {
      setError("Pega un token JWT para continuar.");
      return;
    }
    setError("");
    onTokenLogin(token);
  }

  return (
    <div className="login-shell">
      <section className="login-art">
        <div className="login-art-top"><div className="brand brand-light"><div className="brand-mark"><Icon name="sparkle" size={19} /></div><span>qualify<span className="brand-dot">.</span></span></div><span className="art-tag"><span /> Plataforma de cuidado</span></div>
        <div className="art-content">
          <span className="eyebrow">CUIDAR, CONECTAR, ACOMPAÑAR</span>
          <h1>El cuidado que importa,<br /><em>en buenas manos.</em></h1>
          <p>Un espacio para acompañar a las familias y a quienes cuidan con dedicación.</p>
          <div className="art-quote"><div className="quote-mark">“</div><div><p>La atención cercana transforma cada día en una oportunidad para sentirse mejor.</p><span>La comunidad Qualify</span></div></div>
        </div>
        <div className="art-bottom"><span>© 2026 Qualify</span><span>Administración de comunidad</span></div>
        <div className="art-circle circle-one" /><div className="art-circle circle-two" />
      </section>
      <section className="login-side">
        <div className="login-mobile-brand"><div className="brand-mark"><Icon name="sparkle" size={19} /></div><span>qualify<span className="brand-dot">.</span></span></div>
        <div className="login-card">
          <div className="login-heading"><span className="login-badge"><Icon name="shield" size={16} /></span><span>PORTAL DE ADMINISTRACIÓN</span></div>
          <h2>Qué bueno tenerte de vuelta</h2>
          <p className="login-subtitle">Inicia sesión para continuar con tu espacio de trabajo.</p>
          {error && <div className="form-error">{error}</div>}
          <form onSubmit={submit}>
            <label className="field-label" htmlFor="email">Correo electrónico</label>
            <div className="input-wrap"><Icon name="mail" size={17} /><input id="email" type="email" placeholder="tu@correo.com" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></div>
            <div className="password-label"><label className="field-label" htmlFor="password">Contraseña</label><button type="button" className="forgot-link" onClick={() => setError("La recuperación de contraseña estará disponible cuando se active la autenticación definitiva.")}>¿Olvidaste tu contraseña?</button></div>
            <div className="input-wrap"><Icon name="shield" size={17} /><input id="password" type={showPassword ? "text" : "password"} placeholder="••••••••" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /><button className="show-password" type="button" aria-label="Mostrar contraseña" onClick={() => setShowPassword(!showPassword)}><Icon name="eye" size={17} /></button></div>
            <button className="primary-button login-submit" type="submit" disabled={busy}>{busy ? <span className="spinner" /> : null}{busy ? "Conectando..." : "Iniciar sesión"}<Icon name="arrow" size={17} /></button>
          </form>
          <div className="login-divider"><span />o<span /></div>
          <button className="demo-button" onClick={() => onLogin(email.trim() || "demo@qualify.app", "demo", true)}>Explorar modo demo <Icon name="arrow" size={16} /></button>
          <p className="demo-hint">¿Aún no tienes una cuenta? Usa el modo demo para conocer el panel.</p>
          <button className="token-login-toggle" type="button" onClick={() => { setShowTokenForm(!showTokenForm); setError(""); }}>Probar con token JWT temporal</button>
          {showTokenForm && <form className="token-login-form" onSubmit={submitToken}>
            <label className="form-control"><span>Token de acceso</span><input type="password" autoComplete="off" placeholder="Pega aquí el JWT" value={token} onChange={(event) => setToken(event.target.value)} required /></label>
            <p>Se conserva solo en esta sesión y se usa para consultar ubicaciones.</p>
            <button type="submit" className="primary-button" disabled={busy}>Abrir mapa de cuidadores <Icon name="arrow" size={15} /></button>
          </form>}
        </div>
        <div className="login-footer"><span>Acceso seguro</span><span>·</span><span>Ayuda y soporte</span></div>
      </section>
    </div>
  );
}

function Overview({ users, clients, caregivers, elders, pending, services, paymentSummary, recent, caregiverOwner, onUserClick, onCaregiverClick, onNavigate }) {
  const verified = caregivers.filter((caregiver) => caregiver.verificado).length;
  const payments = paymentSummary || normalizeAdminPaymentSummary(null, services);
  const now = new Date();
  const todayLabel = now.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" }).toUpperCase();
  const monthLabel = now.toLocaleDateString("es-MX", { month: "long", year: "numeric" });
  const newThisMonth = users.filter((user) => {
    const date = new Date(user.creado_en);
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
  }).length;
  return (
    <>
      <div className="welcome-row"><div><div className="eyebrow">{todayLabel} <span className="eyebrow-dot" /></div><h1>Un día para cuidar mejor<span>.</span></h1><p>Esto es lo que está pasando en tu comunidad hoy.</p></div><button className="date-button"><Icon name="calendar" size={16} /> {monthLabel}</button></div>
      <div className="stats-grid">
        <StatCard label="Clientes" value={clients.length} icon="users" tone="blue" meta={`${newThisMonth} nuevos este mes`} onClick={() => onNavigate("clients")} />
        <StatCard label="Cuidadores" value={caregivers.length} icon="heart" tone="green" meta={`${verified} perfiles verificados`} onClick={() => onNavigate("caregivers")} />
        <StatCard label="Adultos mayores" value={elders.length} icon="elder" tone="peach" meta="En cuidado familiar" onClick={() => onNavigate("elders")} />
        <StatCard label="Por verificar" value={pending.length} icon="shield" tone="yellow" meta={pending.length ? "Requieren tu atención" : "Todo está al día"} onClick={() => onNavigate("verification")} />
        <StatCard label="Beneficios cuidadores" value={formatMoney(payments.pendingAmount)} icon="clock" tone="yellow" meta={`Acumulado por cobrar · próximo martes ${payments.nextPaymentDate ? dateLabel(payments.nextPaymentDate) : "programado"}`} onClick={() => onNavigate("payments")} />
        <StatCard label="Ganancia empresa" value={formatMoney(payments.companyCommission)} icon="wallet" tone="green" meta={`Comisión ${payments.commissionRate || 5}% sobre servicios`} onClick={() => onNavigate("payments")} />
      </div>
      <div className="overview-grid">
        <section className="panel activity-panel">
          <div className="panel-heading"><div><h2>Actividad reciente</h2><p>Últimos miembros que se unieron a Qualify</p></div><button className="text-button" onClick={() => onNavigate("clients")}>Ver directorio <Icon name="chevron" size={15} /></button></div>
          <div className="activity-list">
            {recent.length ? recent.map((user, index) => {
              const caregiver = user.rol === "cuidador";
              const profile = caregiver && caregivers.find((item) => String(item.usuario_id) === String(user.id));
              return <button className="activity-row" key={user.id} onClick={() => caregiver && profile ? onCaregiverClick(profile) : onUserClick(user)}>
                <div className={`avatar activity-avatar avatar-tone-${index % 4}`}>{initials(user.nombre)}</div>
                <div className="activity-copy"><strong>{user.nombre || "Sin nombre"}</strong><span>{caregiver ? "Se unió como cuidador" : "Se unió como cliente"}</span></div>
                <div className="activity-date">{dateLabel(user.creado_en)}</div>
                <Icon name="chevron" size={16} />
              </button>;
            }) : <EmptyState title="Aún no hay actividad" text="Cuando se registren usuarios, aparecerán aquí." />}
          </div>
        </section>
        <section className="panel verification-panel">
          <div className="panel-heading"><div><h2>Revisión de perfiles</h2><p>Identidades pendientes de validar</p></div><span className="soft-count">{pending.length} pendientes</span></div>
          {pending.length ? <div className="pending-list">{pending.slice(0, 3).map((item) => {
            const profile = caregivers.find((caregiver) => String(caregiver.id) === String(item.cuidador_id)) || item.cuidadores;
            const owner = caregiverOwner(item.cuidador_id) || item.usuarios;
            return <button className="pending-row" key={item.id} onClick={() => profile && onCaregiverClick(profile)}>
              <div className="avatar pending-avatar">{initials(owner?.nombre || "CU")}</div>
              <div className="pending-copy"><strong>{owner?.nombre || "Cuidador"}</strong><span>{profile?.titulo || "Perfil de cuidador"}</span></div>
              <span className="status status-pending"><i /> Pendiente</span>
            </button>;
          })}<button className="review-button" onClick={() => onNavigate("verification")}>Revisar solicitudes <Icon name="arrow" size={15} /></button></div> : <EmptyState title="Todo al día" text="No tienes verificaciones pendientes." />}
        </section>
      </div>
      <section className="welcome-banner"><div className="welcome-illustration"><div className="plant-pot" /><div className="plant-stem" /><span className="leaf leaf-one" /><span className="leaf leaf-two" /><span className="leaf leaf-three" /></div><div className="welcome-message"><span className="eyebrow">UN PEQUEÑO RECORDATORIO</span><h2>Detrás de cada perfil, hay una historia.</h2><p>Gracias por ayudar a que cada persona encuentre el cuidado que merece.</p></div><div className="banner-spark"><Icon name="sparkle" size={26} /></div></section>
    </>
  );
}

function StatCard({ label, value, icon, tone, meta, onClick }) {
  return <button className="stat-card" onClick={onClick}><div className="stat-top"><span>{label}</span><span className={`stat-icon icon-${tone}`}><Icon name={icon} size={19} /></span></div><strong className="stat-number">{value}</strong><span className="stat-meta">{meta}</span><span className="stat-link">Ver detalles <Icon name="arrow" size={13} /></span></button>;
}

function PageHeader({ eyebrow, title, description, action }) {
  return <div className="directory-header"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

function SearchBox({ value, onChange, placeholder = "Buscar por nombre, correo..." }) {
  return <label className="search-box"><Icon name="search" size={17} /><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /><kbd>⌘ K</kbd></label>;
}

function UserDirectory({ title, description, list, emptyText, onSelect, onEdit, onDelete, query, setQuery, elders }) {
  return <>
    <PageHeader eyebrow="COMUNIDAD" title={title} description={description} />
    <section className="panel directory-panel">
      <div className="table-toolbar"><div><h2>Todos los clientes</h2><span>{list.length} perfiles</span></div><SearchBox value={query} onChange={setQuery} /></div>
      <div className="table-scroll"><table><thead><tr><th>CLIENTE</th><th>PERSONAS REGISTRADAS</th><th>FECHA DE REGISTRO</th><th>CONTACTO</th><th></th></tr></thead><tbody>
        {list.map((user, index) => <tr key={user.id} className="clickable-row" onClick={() => onSelect(user)}>
          <td><div className="person-cell"><div className={`avatar avatar-tone-${index % 4}`}>{initials(user.nombre)}</div><div><strong>{user.nombre || "Sin nombre"}</strong><small>ID #{user.id}</small></div></div></td>
          <td><span className="elder-count">{elders.filter((elder) => String(elder.familiar_id) === String(user.id)).length}</span> <span className="muted-text">adultos mayores</span></td>
          <td>{dateLabel(user.creado_en)}</td><td><span className="email-cell">{user.correo || "Sin correo"}</span><small className="phone-cell">{user.telefono || "Sin teléfono"}</small></td>
          <td><RowActions onEdit={(event) => { event.stopPropagation(); onEdit(user); }} onDelete={(event) => { event.stopPropagation(); onDelete(user); }} /></td>
        </tr>)}
      </tbody></table></div>
      {!list.length && <EmptyState title="No encontramos perfiles" text={query ? emptyText : "Los clientes aparecerán aquí cuando se registren."} />}
    </section>
  </>;
}

function CaregiverDirectory({ caregivers, services, caregiverOwner, query, setQuery, onSelect, onEdit, onDelete, onToggleAvailability, availabilityUpdating }) {
  const verifiedCount = caregivers.filter((item) => item.verificado).length;
  return <>
    <PageHeader eyebrow="RED DE CUIDADO" title="Cuidadores" description="Perfiles, experiencia y estado de validación de tu equipo." action={<div className="header-chip"><span className="green-dot" /> {verifiedCount} verificados</div>} />
    <section className="panel directory-panel">
      <div className="table-toolbar"><div><h2>Directorio de cuidadores</h2><span>{caregivers.length} perfiles</span></div><SearchBox value={query} onChange={setQuery} placeholder="Buscar cuidador o especialidad..." /></div>
      <div className="table-scroll"><table><thead><tr><th>CUIDADOR</th><th>ESPECIALIDAD</th><th>EXPERIENCIA</th><th>TARIFA / HORA</th><th>PAGOS EN PROCESO</th><th>ACUMULADO NETO</th><th>DISPONIBILIDAD</th><th>VERIFICACIÓN</th><th></th></tr></thead><tbody>
        {caregivers.map((caregiver, index) => {
          const owner = caregiverOwner(caregiver.id) || {};
          const payments = summarizePayments(services, caregiver.id);
          return <tr key={caregiver.id} className="clickable-row" onClick={() => onSelect(caregiver)}>
            <td><div className="person-cell"><div className={`avatar avatar-tone-${index % 4}`}>{initials(owner.nombre || "CU")}</div><div><strong>{owner.nombre || "Cuidador"}</strong><small>{owner.correo || `Perfil #${caregiver.id}`}</small></div></div></td>
            <td><span className="specialty-pill">{caregiver.titulo || "Sin especialidad"}</span></td><td>{caregiver.anios_experiencia ?? "—"} años</td>
            <td>{caregiver.tarifa_hora != null ? `$${caregiver.tarifa_hora} MXN` : "Sin tarifa"}</td>
            <td className="payment-metric-cell">{payments ? <><strong>{payments.pendingCount}</strong><small>{formatMoney(payments.pendingAmount)} netos</small></> : "—"}</td>
            <td className="payment-metric-cell">{payments ? <strong>{formatMoney(payments.netEarned)}</strong> : "—"}</td>
            <td className="caregiver-availability-cell">
              <span className={`status ${caregiver.disponible ? "status-approved" : "status-unavailable"}`}><i />{caregiver.disponible ? "Disponible" : "No disponible"}</span>
              <button
                className={`availability-toggle-button ${caregiver.disponible ? "availability-toggle-on" : ""}`}
                aria-label={`${caregiver.disponible ? "Desactivar" : "Activar"} disponibilidad de ${owner.nombre || `cuidador ${caregiver.id}`}`}
                onClick={(event) => { event.stopPropagation(); onToggleAvailability(caregiver); }}
                disabled={availabilityUpdating}
              >
                <Icon name={caregiver.disponible ? "close" : "check"} size={12} />
                {availabilityUpdating ? "Guardando..." : caregiver.disponible ? "Desactivar" : "Activar"}
              </button>
            </td>
            <td><span className={`status ${caregiver.verificado ? "status-approved" : "status-pending"}`}><i />{caregiver.verificado ? "Verificado" : "Pendiente"}</span></td>
            <td><RowActions onEdit={(event) => { event.stopPropagation(); onEdit(caregiver); }} onDelete={(event) => { event.stopPropagation(); onDelete(caregiver); }} /></td>
          </tr>;
        })}
      </tbody></table></div>
      {!caregivers.length && <EmptyState title="No encontramos cuidadores" text={query ? "Prueba con otro nombre o especialidad." : "Los perfiles de cuidadores aparecerán aquí."} />}
    </section>
  </>;
}

function ElderDirectory({ elders, users, onSelect, onEdit, onDelete, onAdd }) {
  return <>
    <PageHeader eyebrow="RED DE CUIDADO" title="Adultos mayores" description="Personas registradas por las familias de la comunidad." action={<button className="primary-button compact-button" onClick={onAdd}><Icon name="plus" size={16} /> Agregar persona</button>} />
    <section className="panel directory-panel">
      <div className="table-toolbar"><div><h2>Personas registradas</h2><span>{elders.length} perfiles</span></div></div>
      <div className="table-scroll"><table><thead><tr><th>PERSONA</th><th>FAMILIAR RESPONSABLE</th><th>FECHA DE NACIMIENTO</th><th>CONDICIONES</th><th></th></tr></thead><tbody>
        {elders.map((elder, index) => {
          const family = users.find((user) => String(user.id) === String(elder.familiar_id));
          return <tr key={elder.id} className="clickable-row" onClick={() => onSelect(elder)}>
            <td><div className="person-cell"><div className={`avatar elder-avatar avatar-tone-${index % 4}`}><Icon name="elder" size={17} /></div><div><strong>{elder.nombre}</strong><small>ID #{elder.id}</small></div></div></td>
            <td>{family?.nombre || "Familia no disponible"}</td><td>{elder.nacimiento ? dateLabel(elder.nacimiento) : "Sin fecha"}</td><td><span className="condition-cell">{elder.condiciones || "Sin condiciones registradas"}</span></td>
            <td><RowActions onEdit={(event) => { event.stopPropagation(); onEdit(elder); }} onDelete={(event) => { event.stopPropagation(); onDelete(elder); }} /></td>
          </tr>;
        })}
      </tbody></table></div>
      {!elders.length && <EmptyState title="Aún no hay personas registradas" text="Cuando los clientes registren personas mayores, aparecerán aquí." />}
    </section>
  </>;
}

function VerificationPage({ items, caregiverOwner, caregivers, onReview, onVerifyCaregiver, verificationUpdating, onSelect }) {
  const pending = items.filter((item) => item.estado === "pendiente");
  const caregiversWithRequest = new Set(items.map((item) => String(item.cuidador_id)));
  const caregiversWithoutPendingRequest = caregivers.filter((caregiver) =>
    !caregiver.verificado && !caregiversWithRequest.has(String(caregiver.id)),
  );
  return <>
    <PageHeader eyebrow="CONTROL DE IDENTIDAD" title="Verificaciones" description="Revisa solicitudes recibidas y perfiles sin solicitud pendiente." action={<span className="header-chip"><span className="yellow-dot" /> {pending.length} solicitudes pendientes</span>} />
    <div className="verification-note"><span className="verification-note-icon"><Icon name="shield" size={19} /></span><div><strong>Revisa cada perfil con atención</strong><p>Al aprobar una verificación, el perfil quedará marcado como verificado en Qualify.</p></div></div>
    <section className="panel directory-panel verification-directory">
      <div className="table-toolbar"><div><h2>Solicitudes pendientes</h2><span>{pending.length} en total</span></div></div>
      {pending.length ? <div className="verification-cards">{pending.map((item) => {
        const caregiver = caregivers.find((profile) => String(profile.id) === String(item.cuidador_id)) || item.cuidadores;
        const owner = caregiverOwner(item.cuidador_id) || item.usuarios || {};
        return <article className="verification-card" key={item.id}>
          <button className="verification-person" onClick={() => caregiver && onSelect(caregiver)}><div className="avatar avatar-tone-2">{initials(owner.nombre || "CU")}</div><div><strong>{owner.nombre || "Cuidador"}</strong><span>{caregiver?.titulo || "Perfil de cuidador"} · Solicitud #{item.id}</span></div></button>
          <div className="document-status"><span className="document-icon"><Icon name="eye" size={17} /></span><div><strong>Documentación de identidad</strong><span>{item.documento_ine_url ? "Identificación disponible" : "INE no disponible"}</span></div><span className="status status-pending"><i />Pendiente</span></div>
          <div className="verification-doc-links">
            {item.documento_ine_url ? <a href={item.documento_ine_url} target="_blank" rel="noreferrer">Ver INE <Icon name="arrow" size={12} /></a> : <span>INE no disponible</span>}
            {item.selfie_url ? <a href={item.selfie_url} target="_blank" rel="noreferrer">Ver selfie <Icon name="arrow" size={12} /></a> : <span>Selfie no disponible</span>}
          </div>
          <div className="verification-actions"><button className="secondary-button" onClick={() => caregiver && onSelect(caregiver)}>Ver perfil</button><button className="reject-button" onClick={() => onReview(item, "rechazado")}><Icon name="close" size={15} /> Rechazar</button><button className="approve-button" onClick={() => onReview(item, "aprobado")}><Icon name="check" size={15} /> Aprobar</button></div>
        </article>;
      })}</div> : <EmptyState title="Todo está al día" text="No hay verificaciones pendientes de revisar." />}
    </section>
    <section className="panel directory-panel verification-directory">
      <div className="table-toolbar"><div><h2>Perfiles sin solicitud pendiente</h2><span>{caregiversWithoutPendingRequest.length} perfiles</span></div></div>
      <p className="verification-history-note">La API no entrega el historial de solicitudes rechazadas; esta lista reúne cuidadores no verificados que no aparecen entre las solicitudes pendientes.</p>
      {caregiversWithoutPendingRequest.length ? <div className="verification-cards">{caregiversWithoutPendingRequest.map((caregiver) => {
        const owner = caregiverOwner(caregiver.id) || {};
        return <article className="verification-card verification-direct-card" key={caregiver.id}>
          <button className="verification-person" onClick={() => onSelect(caregiver)}>
            <div className="avatar avatar-tone-2">{initials(owner.nombre || "CU")}</div>
            <div><strong>{owner.nombre || "Cuidador"}</strong><span>{caregiver.titulo || "Perfil de cuidador"} · Perfil #{caregiver.id}</span></div>
          </button>
          <div className="document-status"><span className="document-icon"><Icon name="shield" size={17} /></span><div><strong>Sin solicitud pendiente</strong><span>Este perfil no tiene documentos pendientes de revisión.</span></div></div>
          <div className="verification-actions verification-direct-actions">
            <button className="secondary-button" onClick={() => onSelect(caregiver)}>Ver perfil</button>
            <button className="approve-button" onClick={() => onVerifyCaregiver(caregiver)} disabled={verificationUpdating}>
              <Icon name="check" size={15} /> {verificationUpdating ? "Verificando..." : "Verificar"}
            </button>
          </div>
        </article>;
      })}</div> : <EmptyState title="No hay perfiles pendientes" text="Todos los cuidadores están verificados o tienen una solicitud pendiente." />}
    </section>
  </>;
}

function AvailabilityPage({ caregivers, query, setQuery, demoMode, loading, refreshing, error, socketConnected, onRefresh }) {
  const [selectedId, setSelectedId] = useState(null);
  const visibleCaregivers = caregivers.filter((caregiver) => {
    const matchesSearch = `${caregiver.nombre || ""} ${caregiver.titulo || ""} ${caregiver.especialidades || ""}`.toLowerCase().includes(query.toLowerCase());
    return matchesSearch && caregiver.disponible !== false;
  });
  const selected = visibleCaregivers.find((caregiver) => String(caregiver.cuidador_id) === String(selectedId));

  return <>
    <PageHeader
      eyebrow="CUIDADORES LIBRES"
      title={selected ? selected.nombre || "Perfil del cuidador" : "Disponibles ahora"}
      description={selected ? "Consulta el perfil y su ubicación aproximada." : "Selecciona un perfil para consultar su ubicación aproximada."}
      action={<button className="secondary-button refresh-map-button" onClick={onRefresh} disabled={refreshing}><span className={refreshing ? "refresh-spin" : ""}><Icon name="refresh" size={15} /></span>{refreshing ? "Actualizando..." : "Actualizar mapa"}</button>}
    />
    <div className="availability-live-status">
      <span className="status status-approved"><i />{visibleCaregivers.length} disponibles</span>
      <span className="socket-state"><i className={socketConnected ? "socket-on" : ""} />{demoMode ? "Ubicaciones de ejemplo" : socketConnected ? "Socket conectado" : "Actualiza cada 15 s"}</span>
    </div>
    {error && <div className="map-error" role="status"><Icon name="close" size={15} /><span>No se pudo actualizar el mapa: {error}</span><button onClick={onRefresh}>Reintentar</button></div>}
    {selected ? <section className="available-detail-view">
      <button className="secondary-button available-back-button" onClick={() => setSelectedId(null)}><Icon name="chevron" size={15} /> Volver a perfiles</button>
      <div className="available-detail-layout">
        <article className="panel available-profile-summary">
          <div className="avatar avatar-large avatar-tone-0">{initials(selected.nombre || "CU")}</div>
          <span className="status status-approved"><i />Disponible ahora</span>
          <h2>{selected.nombre || "Cuidador"}</h2>
          <p>{selected.titulo || "Cuidador verificado"}</p>
          <div className="available-profile-facts">
            <span>{selected.anios_experiencia != null ? `${selected.anios_experiencia} años de experiencia` : "Experiencia no especificada"}</span>
            <strong>{selected.tarifa_hora != null ? `$${selected.tarifa_hora} MXN / hora` : "Tarifa no especificada"}</strong>
          </div>
          <div className="available-profile-specialties"><strong>Especialidades</strong><span>{selected.especialidades || "Sin especialidades registradas"}</span></div>
          {selected.descripcion && <p className="available-profile-description">{selected.descripcion}</p>}
        </article>
        <section className="panel selected-map-panel">
          <div className="selected-map-heading"><div><h2>Ubicación del cuidador</h2><p>Ubicación aproximada, con precisión cercana a 200 m.</p></div></div>
          {hasCoordinates(selected) ? <>
            <div className="selected-map-frame"><CaregiverMap caregivers={[selected]} selectedId={selectedId} onSelect={setSelectedId} /></div>
            {selected.ubicacion_origen === "ultima_conocida" ? (
              <div className="selected-location-details">
                <span><Icon name="map" size={14} /> Última ubicación conocida</span>
                <strong>Reportada durante un servicio{selected.actualizado_en ? ` el ${dateLabel(selected.actualizado_en)}` : ""}. No hay GPS libre reciente.</strong>
              </div>
            ) : selected.direccion_formateada ? (
              <div className="selected-location-details"><span><Icon name="map" size={14} /> Ubicación aproximada</span><strong>{selected.direccion_formateada}</strong></div>
            ) : null}
          </> : <div className="availability-location-missing"><span><Icon name="map" size={20} /></span><strong>Ubicación no disponible</strong><p>Este cuidador está activo, pero todavía no ha reportado su GPS ni tiene una ubicación de servicio reciente.</p><button className="secondary-button" onClick={onRefresh} disabled={refreshing}>{refreshing ? "Actualizando..." : "Actualizar ubicación"}</button></div>}
        </section>
      </div>
    </section> : <section className="panel available-directory-panel">
      <div className="live-map-heading">
        <div><h2>Perfiles disponibles ahora</h2><p>El mapa se mostrará únicamente al abrir un perfil.</p></div>
        <span className="count-bubble">{visibleCaregivers.length}</span>
      </div>
      <div className="available-directory-toolbar"><SearchBox value={query} onChange={setQuery} placeholder="Buscar cuidador..." /></div>
      {visibleCaregivers.length ? <div className="available-profile-grid">{visibleCaregivers.map((caregiver, index) => (
        <button className="panel available-profile-card" key={caregiver.cuidador_id} onClick={() => setSelectedId(caregiver.cuidador_id)}>
          <div className={`avatar avatar-tone-${index % 4}`}>{initials(caregiver.nombre || "CU")}</div>
          <div className="available-profile-card-info"><strong>{caregiver.nombre || "Cuidador"}</strong><span>{caregiver.titulo || "Cuidador verificado"}</span></div>
          <span className="status status-approved"><i />Disponible</span>
          <div className="available-profile-card-footer"><span>{caregiver.anios_experiencia != null ? `${caregiver.anios_experiencia} años de experiencia` : "Experiencia no especificada"}</span><span>{caregiver.tarifa_hora != null ? `$${caregiver.tarifa_hora} MXN / hora` : "Tarifa no especificada"}</span></div>
          <span className="available-profile-open">Ver perfil y ubicación <Icon name="chevron" size={14} /></span>
        </button>
      ))}</div> : <EmptyState
        title={loading ? "Buscando cuidadores" : query ? "Sin coincidencias" : "No hay cuidadores activos ahora"}
        text={loading ? "Consultando disponibilidad y ubicaciones recientes." : query ? "Prueba con otro nombre o especialidad." : "Aquí aparecen los cuidadores verificados con disponibilidad activa y sin un servicio en curso. Si no han reportado GPS reciente, se muestra su última ubicación conocida o el aviso de ubicación no disponible."}
      />}
    </section>}
  </>;
}

function CaregiverMap({ caregivers, selectedId, onSelect }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const markersRef = useRef(new Map());
  const hasCenteredRef = useRef(false);
  const onSelectRef = useRef(onSelect);

  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);

  useEffect(() => {
    if (!containerRef.current) return undefined;
    const map = L.map(containerRef.current, { scrollWheelZoom: false }).setView([23.6345, -102.5528], 5);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    mapRef.current = map;
    layerRef.current = L.featureGroup().addTo(map);
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      markersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    map.closePopup();
    layer.clearLayers();
    markersRef.current.clear();
    if (!caregivers.length) {
      map.setView([23.6345, -102.5528], 5);
      hasCenteredRef.current = false;
      return;
    }

    caregivers.forEach((caregiver) => {
      const location = caregiverCoordinates(caregiver);
      if (!location) return;
      const id = String(caregiver.cuidador_id);
      const marker = L.marker(location, {
        icon: L.divIcon({
          className: "caregiver-map-marker",
          html: '<span class="marker-pulse"><span></span></span>',
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        }),
      }).addTo(layer);
      marker.on("click", () => onSelectRef.current(caregiver.cuidador_id));
      const popup = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = caregiver.nombre || "Cuidador";
      const status = document.createElement("span");
      status.textContent = caregiver.direccion_formateada || "Ubicación aproximada · Disponible ahora";
      popup.append(name, status);
      marker.bindPopup(popup);
      markersRef.current.set(id, marker);

      const precision = Number(caregiver.precision_metros);
      if (Number.isFinite(precision) && precision > 0) {
        L.circle(location, { radius: precision, color: "#4b8c63", weight: 1, fillColor: "#71ad7b", fillOpacity: 0.12 }).addTo(layer);
      }
    });

    const locations = caregivers.map(caregiverCoordinates).filter(Boolean);
    if (locations.length && !hasCenteredRef.current) {
      if (locations.length === 1) map.setView(locations[0], 13);
      else map.fitBounds(L.latLngBounds(locations).pad(0.18), { maxZoom: 13 });
      hasCenteredRef.current = true;
    }

    const selectedMarker = markersRef.current.get(String(selectedId));
    if (selectedMarker) {
      const position = selectedMarker.getLatLng();
      map.flyTo(position, Math.max(map.getZoom(), 13), { duration: 0.45 });
      selectedMarker.openPopup();
    }
  }, [caregivers, selectedId]);

  return <div className="caregiver-map" ref={containerRef} role="img" aria-label="Mapa de ubicaciones aproximadas de cuidadores disponibles" />;
}

function RowActions({ onEdit, onDelete }) {
  return <div className="row-actions"><button className="row-icon-button" aria-label="Editar" onClick={onEdit}><Icon name="edit" size={15} /></button><button className="row-icon-button danger-hover" aria-label="Eliminar" onClick={onDelete}><Icon name="trash" size={15} /></button></div>;
}

function EmptyState({ title, text }) {
  return <div className="empty-state"><span className="empty-icon"><Icon name="sparkle" size={20} /></span><strong>{title}</strong><p>{text}</p></div>;
}

function DetailPanel({ selected, users, caregivers, elders, caregiverOwner, caregiverForUser, availableCaregivers, mapLoading, mapError, onClose, onEdit, onDelete, onSelectElder, onSelectUser }) {
  const { kind, record } = selected;
  const isElder = kind === "elder";
  const isCaregiver = kind === "caregiver";
  const owner = isCaregiver ? caregiverOwner(record.id) : null;
  const caregiverLocation = isCaregiver
    ? availableCaregivers.find((item) => String(item.cuidador_id) === String(record.id))
    : null;
  const isCaregiverAvailable = isCaregiver && record.disponible === true;
  const user = isElder ? users.find((item) => String(item.id) === String(record.familiar_id)) : record;
  const profile = isCaregiver ? record : caregiverForUser(record.id);
  const relatedElders = !isElder && !isCaregiver ? elders.filter((item) => String(item.familiar_id) === String(record.id)) : [];
  const displayName = isElder ? record.nombre : isCaregiver ? owner?.nombre || "Cuidador" : record.nombre;
  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="detail-drawer">
      <div className="drawer-top"><span>{isElder ? "PERFIL DE PERSONA" : isCaregiver ? "PERFIL DE CUIDADOR" : "PERFIL DE CLIENTE"}</span><button className="icon-button" aria-label="Cerrar detalle" onClick={onClose}><Icon name="close" /></button></div>
      <div className="drawer-profile"><div className={`avatar avatar-large ${isElder ? "elder-avatar" : ""}`}>{isElder ? <Icon name="elder" size={25} /> : initials(displayName)}</div><h2>{displayName || "Sin nombre"}</h2><span className="role-label">{isElder ? "Adulto mayor" : isCaregiver ? "Cuidador" : "Cliente"}</span>{isCaregiver && <span className={`status ${record.verificado ? "status-approved" : "status-pending"}`}><i />{record.verificado ? "Verificado" : "Pendiente de verificación"}</span>}</div>
      <div className="drawer-actions"><button className="secondary-button" onClick={() => onEdit(kind, isElder ? record : isCaregiver ? record : record)}><Icon name="edit" size={15} /> Editar perfil</button><button className="drawer-delete" aria-label="Eliminar" onClick={() => onDelete(isElder ? "elder" : isCaregiver ? "caregiver" : "user", isElder ? record : isCaregiver ? record : record)}><Icon name="trash" size={16} /></button></div>
      <div className="drawer-scroll">
        <section className="detail-section"><h3>Información de cuenta</h3>
          {!isElder && <><DetailLine icon="mail" label="Correo electrónico" value={owner?.correo || user?.correo} /><DetailLine icon="phone" label="Teléfono" value={owner?.telefono || user?.telefono} /><DetailLine icon="clock" label="Fecha de creación" value={dateLabel((owner || user)?.creado_en)} /></>}
          {isElder && <><DetailLine icon="clock" label="Fecha de nacimiento" value={record.nacimiento ? dateLabel(record.nacimiento) : "No registrada"} /><DetailLine icon="users" label="Familiar responsable" value={user?.nombre || "No disponible"} /></>}
        </section>
        {isCaregiver && <section className="detail-section"><h3>Perfil profesional</h3><DetailLine icon="users" label="ID del cuidador" value={`#${record.id}`} /><DetailLine icon="shield" label="Título" value={record.titulo} /><DetailLine icon="clock" label="Experiencia" value={record.anios_experiencia != null ? `${record.anios_experiencia} años` : null} /><DetailLine icon="heart" label="Tarifa por hora" value={record.tarifa_hora != null ? `$${record.tarifa_hora} MXN` : null} /><div className="detail-long"><span>Especialidades</span><p>{record.especialidades || "No registradas"}</p></div>{record.descripcion && <div className="detail-long"><span>Acerca del cuidador</span><p>{record.descripcion}</p></div>}</section>}
        {isCaregiver && isCaregiverAvailable && <section className="detail-section caregiver-location-section">
          <h3>Ubicación del cuidador</h3>
          {caregiverLocation && hasCoordinates(caregiverLocation) ? <>
            <div className="caregiver-profile-map"><CaregiverMap caregivers={[caregiverLocation]} selectedId={caregiverLocation.cuidador_id} onSelect={() => null} /></div>
            <p className="caregiver-profile-location-label"><Icon name="map" size={13} /> {caregiverLocation.ubicacion_origen === "ultima_conocida" ? `Última ubicación conocida${caregiverLocation.actualizado_en ? ` (${dateLabel(caregiverLocation.actualizado_en)})` : ""}` : "Ubicación aproximada"}</p>
            {caregiverLocation.direccion_formateada && <p className="caregiver-profile-address">{caregiverLocation.direccion_formateada}</p>}
          </> : <p className="caregiver-profile-location-empty">
            {mapLoading ? "Consultando ubicación reciente..." : mapError ? `No se pudo consultar la ubicación: ${mapError}` : "No hay una ubicación reciente disponible para este cuidador."}
          </p>}
        </section>}
        {isElder && <section className="detail-section"><h3>Datos de cuidado</h3><div className="detail-long"><span>Condiciones</span><p>{record.condiciones || "Sin condiciones registradas"}</p></div><div className="detail-long"><span>Notas</span><p>{record.notas || "Sin notas"}</p></div></section>}
        {!isCaregiver && !isElder && <section className="detail-section"><div className="section-title-row"><h3>Personas registradas</h3><span className="count-bubble">{relatedElders.length}</span></div>{relatedElders.length ? relatedElders.map((elder) => <button className="related-person" key={elder.id} onClick={() => onSelectElder(elder)}><div className="avatar avatar-small elder-avatar"><Icon name="elder" size={16} /></div><span><strong>{elder.nombre}</strong><small>{elder.nacimiento ? `Nació el ${dateLabel(elder.nacimiento)}` : "Sin fecha de nacimiento"}</small></span><Icon name="chevron" size={15} /></button>) : <p className="no-related">Este cliente todavía no registra personas mayores.</p>}</section>}
        {isElder && user && <button className="related-family" onClick={() => onSelectUser(user)}><div className="avatar avatar-small">{initials(user.nombre)}</div><span><small>CUENTA FAMILIAR</small><strong>{user.nombre}</strong></span><Icon name="chevron" size={15} /></button>}
      </div>
    </aside>
  </div>;
}

function DetailLine({ icon, label, value }) {
  return <div className="detail-line"><span className="detail-line-icon"><Icon name={icon} size={16} /></span><span className="detail-line-copy"><small>{label}</small><strong>{value || "No registrado"}</strong></span></div>;
}

function EditModal({ kind, record, users, caregivers, onClose, onSave }) {
  const [values, setValues] = useState(() => {
    if (kind === "elder") return { nombre: record?.nombre || "", familiar_id: record?.familiar_id || users.find((user) => user.rol === "familiar")?.id || "", nacimiento: record?.nacimiento || "", condiciones: record?.condiciones || "", notas: record?.notas || "" };
    const caregiver = kind === "caregiver" ? record : null;
    const owner = users.find((user) => String(user.id) === String(caregiver?.usuario_id)) || record || {};
    return {
      nombre: owner.nombre || "", correo: owner.correo || "", telefono: owner.telefono || "",
      rol: owner.rol || "familiar", titulo: caregiver?.titulo || "", cedula: caregiver?.cedula || "",
      rfc: caregiver?.rfc || "", descripcion: caregiver?.descripcion || "",
      anios_experiencia: caregiver?.anios_experiencia ?? 0, tarifa_hora: caregiver?.tarifa_hora ?? 0,
      especialidades: caregiver?.especialidades || "", verificado: Boolean(caregiver?.verificado),
    };
  });
  const [saving, setSaving] = useState(false);
  const isNew = !record;
  const title = kind === "elder" ? (isNew ? "Agregar persona mayor" : "Editar persona mayor") : kind === "caregiver" ? "Editar cuidador" : (isNew ? "Agregar cliente" : "Editar cliente");
  function update(key, value) { setValues((current) => ({ ...current, [key]: value })); }
  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    try { await onSave(values); } finally { setSaving(false); }
  }
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="edit-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <div className="modal-heading"><div><span className="eyebrow">GESTIÓN DE PERFIL</span><h2 id="modal-title">{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Cerrar"><Icon name="close" /></button></div>
    <form onSubmit={submit} className="modal-form">
      {kind === "elder" ? <>
        <FormField label="Nombre completo" value={values.nombre} onChange={(value) => update("nombre", value)} required />
        <FormSelect label="Familiar responsable" value={values.familiar_id} onChange={(value) => update("familiar_id", value)} required options={users.filter((user) => user.rol === "familiar" || user.rol === "cliente").map((user) => ({ value: user.id, label: user.nombre }))} />
        <FormField label="Fecha de nacimiento" value={values.nacimiento} type="date" onChange={(value) => update("nacimiento", value)} />
        <FormField label="Condiciones de salud" value={values.condiciones} onChange={(value) => update("condiciones", value)} />
        <FormTextarea label="Notas de cuidado" value={values.notas} onChange={(value) => update("notas", value)} />
      </> : <>
        <FormField label="Nombre completo" value={values.nombre} onChange={(value) => update("nombre", value)} required />
        <div className="form-grid"><FormField label="Correo electrónico" type="email" value={values.correo} onChange={(value) => update("correo", value)} required /><FormField label="Teléfono" value={values.telefono} onChange={(value) => update("telefono", value)} /></div>
        {kind === "caregiver" && <>
          <FormField label="Título profesional" value={values.titulo} onChange={(value) => update("titulo", value)} />
          <div className="form-grid"><FormField label="Años de experiencia" type="number" min="0" value={values.anios_experiencia} onChange={(value) => update("anios_experiencia", value)} /><FormField label="Tarifa por hora (MXN)" type="number" min="0" value={values.tarifa_hora} onChange={(value) => update("tarifa_hora", value)} /></div>
          <FormField label="Especialidades" value={values.especialidades} onChange={(value) => update("especialidades", value)} />
          <FormTextarea label="Descripción profesional" value={values.descripcion} onChange={(value) => update("descripcion", value)} />
          <label className="checkbox-field"><input type="checkbox" checked={values.verificado} onChange={(event) => update("verificado", event.target.checked)} /> Perfil verificado</label>
        </>}
      </>}
      <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button type="submit" className="primary-button" disabled={saving}>{saving ? "Guardando..." : "Guardar cambios"}</button></div>
    </form>
  </section></div>;
}

function FormField({ label, value, onChange, type = "text", required = false, min }) {
  return <label className="form-control"><span>{label}</span><input type={type} value={value ?? ""} min={min} onChange={(event) => onChange(event.target.value)} required={required} /></label>;
}

function FormTextarea({ label, value, onChange }) {
  return <label className="form-control"><span>{label}</span><textarea rows="3" value={value || ""} onChange={(event) => onChange(event.target.value)} /></label>;
}

function FormSelect({ label, value, onChange, options, required = false }) {
  return <label className="form-control"><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)} required={required}>{options.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select></label>;
}

const PAYMENT_STEPS = [
  { key: "pendiente", label: "Pendiente" },
  { key: "en_proceso", label: "En proceso" },
  { key: "pagado", label: "Pagado" },
  { key: "liquidado", label: "Liquidado" },
];

function PaymentProgressBar({ estado }) {
  if (estado === "cancelado") {
    return (
      <div className="payment-bar-wrap">
        <div className="payment-bar-track">
          <div className="payment-bar-fill cancelled" style={{ width: "100%" }} />
        </div>
        <span className="payment-bar-label cancelled">Cancelado</span>
      </div>
    );
  }
  const idx = PAYMENT_STEPS.findIndex((s) => s.key === estado);
  const stepIndex = idx === -1 ? 0 : idx;
  const pct = Math.round(((stepIndex + 1) / PAYMENT_STEPS.length) * 100);
  return (
    <div className="payment-bar-wrap">
      <div className="payment-bar-track">
        <div className={`payment-bar-fill state-${estado}`} style={{ width: `${pct}%` }} />
      </div>
      <div className="payment-bar-steps">
        {PAYMENT_STEPS.map((s, i) => (
          <span key={s.key} className={i <= stepIndex ? "step-active" : "step-muted"}>
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

const PAYMENT_FILTERS = [
  { key: "todos", label: "Todos" },
  { key: "pendiente", label: "Pendientes" },
  { key: "en_proceso", label: "En proceso" },
  { key: "pagado", label: "Pagados" },
  { key: "liquidado", label: "Liquidados" },
  { key: "cancelado", label: "Cancelados" },
];

const PAYMENT_STATUS_META = {
  pendiente: { label: "Pendiente", tone: "neutral" },
  en_proceso: { label: "En proceso", tone: "warning" },
  pagado: { label: "Pagado", tone: "info" },
  liquidado: { label: "Liquidado", tone: "success" },
  cancelado: { label: "Cancelado", tone: "danger" },
};

function paymentStatusMeta(estado) {
  return PAYMENT_STATUS_META[estado] || { label: estado || "Sin estado", tone: "neutral" };
}

function paymentDateLabel(value) {
  if (!value) return "por confirmar";
  const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(String(value));
  const date = isoDate ? new Date(`${value}T12:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("es-MX", { day: "numeric", month: "short" });
}

function paymentDateTime(value) {
  if (!value) return "Sin registro";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sin registro";
  return date.toLocaleString("es-MX", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function PaymentsPage({ data, loading, onRefresh, onSync, onChangeState, onLiquidarCuidador }) {
  const [filter, setFilter] = useState("todos");
  useEffect(() => {
    onRefresh();
  }, []);

  const todosPagos = data?.pagos || [];
  const pagos = todosPagos.filter((p) => (filter === "todos" ? true : p.estado_pago === filter));
  const totales = data?.totales || {};
  const acumuladoCuidadores = data?.acumulado_cuidadores || [];
  const proximoPago = data?.proximo_pago_fecha || null;
  const automatizacion = data?.automatizacion;
  const autoActiva = Boolean(automatizacion?.activo && automatizacion?.stripe_configurado);
  const ultimoResultado = automatizacion?.ultimo_resultado || {};
  const ultimaSync = automatizacion?.ultima_ejecucion
    ? paymentDateTime(automatizacion.ultima_ejecucion)
    : "Aún no se ha ejecutado";
  const conteos = PAYMENT_FILTERS.reduce((acc, item) => {
    acc[item.key] = item.key === "todos"
      ? todosPagos.length
      : todosPagos.filter((p) => p.estado_pago === item.key).length;
    return acc;
  }, {});

  return (
    <section className="page-section payments-page">
      <header className="payments-hero">
        <div className="payments-hero-copy">
          <span className="eyebrow">FINANZAS · COBROS Y LIQUIDACIONES</span>
          <h2>Pagos automatizados</h2>
          <p>Stripe concilia los cobros con tarjeta y liquida automáticamente los servicios finalizados de cuidadores con Stripe Connect.</p>
          <div className="payments-hero-badges">
            <span className={`auto-pill ${autoActiva ? "is-live" : "is-paused"}`}>
              <i />
              {autoActiva ? "Automatización activa" : "Automatización en espera"}
            </span>
            <span className="auto-pill is-soft">
              <Icon name="clock" size={12} />
              Corte semanal: martes {paymentDateLabel(proximoPago)}
            </span>
          </div>
        </div>
        <div className="payments-hero-actions">
          <button className="payments-sync-button" onClick={onSync} disabled={loading}>
            <span className={loading ? "refresh-spin" : ""}><Icon name="refresh" size={15} /></span>
            {loading ? "Sincronizando..." : "Sincronizar ahora"}
          </button>
          <button className="secondary-button" onClick={onRefresh} disabled={loading}>
            Actualizar vista
          </button>
        </div>
      </header>

      <div className="payment-stats">
        <article className="payment-stat stat-green">
          <span className="payment-stat-icon"><Icon name="wallet" size={20} /></span>
          <div>
            <span className="payment-stat-label">Total cobrado</span>
            <strong>{formatMoney(totales.total_cobrado || 0)}</strong>
            <small>{totales.servicios_totales || 0} servicios registrados</small>
          </div>
        </article>
        <article className="payment-stat stat-blue">
          <span className="payment-stat-icon"><Icon name="sparkle" size={20} /></span>
          <div>
            <span className="payment-stat-label">Comisión Qualify 5%</span>
            <strong>{formatMoney(totales.comision_total || 0)}</strong>
            <small>Ingreso de la plataforma</small>
          </div>
        </article>
        <article className="payment-stat stat-amber">
          <span className="payment-stat-icon"><Icon name="clock" size={20} /></span>
          <div>
            <span className="payment-stat-label">Por liquidar</span>
            <strong>{formatMoney(totales.por_liquidar || 0)}</strong>
            <small>Listo para pagar al cuidador</small>
          </div>
        </article>
        <article className="payment-stat stat-slate">
          <span className="payment-stat-icon"><Icon name="card" size={20} /></span>
          <div>
            <span className="payment-stat-label">Pendiente de cobro</span>
            <strong>{formatMoney(totales.total_pendiente || 0)}</strong>
            <small>{totales.servicios_pendientes || 0} servicios por cobrar</small>
          </div>
        </article>
      </div>

      <section className={`automation-card ${autoActiva ? "is-live" : "is-paused"}`}>
        <span className="automation-icon"><Icon name="sparkle" size={22} /></span>
        <div className="automation-copy">
          <div className="automation-title-row">
            <strong>{autoActiva ? "Pagos y liquidaciones automáticas" : "Automatización pendiente de Stripe"}</strong>
            <span className="automation-badge">
              {autoActiva ? `Cada ${automatizacion?.intervalo_minutos || 5} min` : "Stripe no configurado"}
            </span>
          </div>
          <p>
            {autoActiva
              ? "La plataforma revisa Stripe, actualiza los pagos y transfiere el 95% al cuidador cuando su cuenta Connect está lista."
              : "Configura STRIPE_SECRET_KEY en el servidor para activar la conciliación y las transferencias automáticas."}
          </p>
          <div className="automation-meta">
            <span><Icon name="refresh" size={12} /> Última ejecución: <b>{ultimaSync}</b></span>
            <span><Icon name="check" size={12} /> Revisados: <b>{ultimoResultado.revisados || 0}</b></span>
            <span><Icon name="wallet" size={12} /> Liquidados: <b>{ultimoResultado.liquidados || 0}</b></span>
            {(ultimoResultado.requieren_connect || 0) > 0 && (
              <span className="automation-warning"><Icon name="shield" size={12} /> Requieren Connect: <b>{ultimoResultado.requieren_connect}</b></span>
            )}
          </div>
        </div>
      </section>

      <section className="payments-block">
        <div className="payments-block-head">
          <div>
            <h3>Liquidaciones por cuidador</h3>
            <p>Saldo acumulado de servicios pagados que aún no se transfiere al cuidador.</p>
          </div>
          <span className="payments-block-count">{acumuladoCuidadores.length}</span>
        </div>

        {acumuladoCuidadores.length === 0 ? (
          <div className="payments-empty">
            <span><Icon name="wallet" size={22} /></span>
            <strong>Sin liquidaciones pendientes</strong>
            <p>Cuando un familiar pague un servicio, aquí aparecerá el saldo del cuidador listo para transferirse.</p>
          </div>
        ) : (
          <div className="settlement-grid">
            {acumuladoCuidadores.map((c, index) => (
              <article className="settlement-card" key={c.cuidador_id}>
                <div className="settlement-top">
                  <div className={`avatar avatar-tone-${index % 4}`}>{initials(c.cuidador_nombre || "CU")}</div>
                  <div className="settlement-person">
                    <strong>{c.cuidador_nombre || "Cuidador"}</strong>
                    <span>{c.cuidador_correo || "Sin correo registrado"}</span>
                  </div>
                  <span className={`payout-pill ${c.pago_automatico ? "is-ready" : "is-pending"}`}>
                    <i />
                    {c.pago_automatico ? "Stripe Connect" : "Requiere Connect"}
                  </span>
                </div>
                <div className="settlement-amounts">
                  <div>
                    <span>Por pagar</span>
                    <strong>{formatMoney(c.acumulado_por_pagar || 0)}</strong>
                  </div>
                  <div>
                    <span>Ya liquidado</span>
                    <strong>{formatMoney(c.total_liquidado || 0)}</strong>
                  </div>
                </div>
                <div className="settlement-footer">
                  <span>{c.servicios_por_liquidar || 0} servicio(s) por liquidar</span>
                  <button
                    className="pay-action primary"
                    disabled={!c.acumulado_por_pagar || c.acumulado_por_pagar <= 0}
                    onClick={() => onLiquidarCuidador(c.cuidador_id, c.cuidador_nombre)}
                  >
                    <Icon name="wallet" size={14} /> {c.pago_automatico ? "Liquidar ahora" : "Registrar liquidación"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="payments-block">
        <div className="payments-block-head">
          <div>
            <h3>Movimientos</h3>
            <p>Cada cobro, comisión y transferencia con su estado en tiempo real.</p>
          </div>
          <span className="payments-block-count">{pagos.length}</span>
        </div>

        <div className="payments-filter-bar">
          {PAYMENT_FILTERS.map((item) => (
            <button
              key={item.key}
              className={`payments-chip ${filter === item.key ? "is-active" : ""}`}
              onClick={() => setFilter(item.key)}
            >
              {item.label}
              <b>{conteos[item.key] ?? 0}</b>
            </button>
          ))}
        </div>

        {pagos.length === 0 ? (
          <div className="payments-empty">
            <span><Icon name="card" size={22} /></span>
            <strong>Sin movimientos con este filtro</strong>
            <p>Prueba con otro estado o registra un nuevo servicio para verlo aquí.</p>
          </div>
        ) : (
          <div className="payment-list">
            {pagos.map((p) => {
              const meta = paymentStatusMeta(p.estado_pago);
              const metodo = p.metodo_pago
                ? `${p.metodo_pago.marca || "Tarjeta"} •••• ${p.metodo_pago.ultimos_4 || "----"}`
                : p.stripe_payment_intent_id
                  ? "Tarjeta Stripe"
                  : "Sin método registrado";
              const puedeRegistrarPago = p.estado_pago !== "pagado" && p.estado_pago !== "liquidado" && p.estado_pago !== "cancelado";
              return (
                <article className="payment-row" key={p.servicio_id}>
                  <div className="payment-row-main">
                    <span className="payment-row-icon"><Icon name="card" size={18} /></span>
                    <div className="payment-row-copy">
                      <div className="payment-row-title">
                        <strong>Servicio #{p.servicio_id}</strong>
                        <span className={`pay-status tone-${meta.tone}`}>{meta.label}</span>
                        {p.pago_automatico && p.estado_pago === "pagado" && <span className="pay-status tone-auto">Auto</span>}
                      </div>
                      <p>{p.familiar_nombre} · Paciente: {p.abuelo_nombre} · Cuidador: {p.cuidador_nombre}</p>
                      <div className="payment-row-meta">
                        <span><Icon name="card" size={12} /> {metodo}</span>
                        <span><Icon name="clock" size={12} /> {paymentDateTime(p.creado_en)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="payment-row-amounts">
                    <div><span>Total</span><strong>{formatMoney(p.total || 0)}</strong></div>
                    <div><span>Comisión 5%</span><strong>{formatMoney(p.monto_plataforma || 0)}</strong></div>
                    <div className="net"><span>Cuidador 95%</span><strong>{formatMoney(p.monto_cuidador || 0)}</strong></div>
                  </div>

                  <div className="payment-row-progress">
                    <PaymentProgressBar estado={p.estado_pago} />
                  </div>

                  <div className="payment-row-actions">
                    {puedeRegistrarPago && (
                      <button
                        className="pay-action primary"
                        title="Registrar el pago recibido; después podrás liquidarlo"
                        onClick={() => onChangeState(p.servicio_id, "pagado")}
                      >
                        <Icon name="check" size={14} /> Registrar pago
                      </button>
                    )}
                    {p.estado_pago === "pagado" && (
                      <button className="pay-action primary" onClick={() => onChangeState(p.servicio_id, "liquidado")}>
                        <Icon name="wallet" size={14} /> Liquidar
                      </button>
                    )}
                    {p.estado_pago !== "cancelado" && p.estado_pago !== "liquidado" && (
                      <button className="pay-action ghost" onClick={() => onChangeState(p.servicio_id, "cancelado")}>
                        Cancelar
                      </button>
                    )}
                    {p.estado_pago === "liquidado" && (
                      <span className="payment-row-done"><Icon name="check" size={14} /> Completado</span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}

function AdminsPage({ admins, onCreateAdmin }) {
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [telefono, setTelefono] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      const ok = await onCreateAdmin({ nombre, correo, telefono, password });
      if (ok) {
        setNombre("");
        setCorreo("");
        setTelefono("");
        setPassword("");
      }
    } catch (err) {
      setFormError(err.message || "No se pudo crear el administrador.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="page-section">
      <div className="section-head">
        <div>
          <h2>Administradores</h2>
          <p className="muted">Crea cuentas de administrador para que tu equipo pueda verificar cuidadores y monitorear pagos.</p>
        </div>
      </div>

      <div className="table-card" style={{ padding: 20, marginBottom: 20 }}>
        <h3 style={{ marginTop: 0 }}>Nuevo administrador</h3>
        <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
          <input required placeholder="Nombre completo" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <input required type="email" placeholder="Correo electrónico" value={correo} onChange={(e) => setCorreo(e.target.value)} />
          <input placeholder="Teléfono (opcional)" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
          <input required type="password" minLength={8} maxLength={72} placeholder="Contraseña (mín. 8)" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="btn-primary" type="submit" disabled={saving}>
            {saving ? "Creando..." : "Crear administrador"}
          </button>
        </form>
        {formError && <p style={{ color: "#dc2626", marginTop: 10 }}>{formError}</p>}
      </div>

      <div className="table-card">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Nombre</th>
              <th>Correo</th>
              <th>Teléfono</th>
            </tr>
          </thead>
          <tbody>
            {admins.length === 0 ? (
              <tr><td colSpan={4} style={{ textAlign: "center", padding: 20 }}>No hay administradores cargados.</td></tr>
            ) : (
              admins.map((a) => (
                <tr key={a.id}>
                  <td>#{a.id}</td>
                  <td>{a.nombre}</td>
                  <td>{a.correo}</td>
                  <td>{a.telefono || "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
