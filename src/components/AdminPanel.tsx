import {
  ArrowLeft,
  Check,
  Database,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  LayoutDashboard,
  Link2,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Settings,
  ShoppingBag,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AboutContent,
  Coupon,
  HeroSlide,
  Order,
  OrderStatus,
  PaymentVerificationStatus,
  Product,
  ProductCategory,
  ProductColorOption,
  ProductImage,
  ProductVariant,
  StoreSettings,
} from '../types';
import {
  ALL_ORDER_STATUSES,
  PREORDER_ADVANCE_PER_UNIT,
  buildOrderCustomerMessage,
  buildProductShareUrl,
  buildWhatsAppUrl,
  downloadHeroSlidesCSVTemplate,
  downloadProductCSVTemplate,
  exportOrdersToCSV,
  formatBDT,
  getPaymentVerificationLabel,
  getProductStockStatus,
  parseHeroSlidesCSV,
  parseProductsCSV,
  type BulkCSVResult,
} from '../utils/store';
import { slugifyCategory, type SupabaseStatus } from '../lib/supabase';
import {
  auditProductSeo,
  generateDefaultImageAlt,
  generateDefaultProductSeoDescription,
  generateDefaultProductSeoTitle,
  slugifySeo,
} from '../lib/seo';
import { AboutUsAdmin } from './AboutUsAdmin';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ProductMedia } from './ProductMedia';
import { SeoOverviewAdmin } from './SeoOverviewAdmin';

interface AdminPanelProps {
  products: Product[];
  orders: Order[];
  coupons: Coupon[];
  settings: StoreSettings;
  aboutContent: AboutContent;
  onExitAdmin: () => void;
  onSaveProduct: (product: Product) => void;
  onAdjustProductStock: (productId: string, delta: number) => void;
  onBulkImportProducts: (products: Product[]) => void;
  onDeleteProduct: (productId: string) => void;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void;
  onVerifyOrderPayment: (
    orderId: string,
    action: 'verify' | 'reject' | 'info_requested',
    adminNote?: string
  ) => void;
  onUpdateOrderCourier: (orderId: string, courierName: string, trackingCode: string) => void;
  onDeleteOrder: (orderId: string) => void;
  onAddCoupon: (coupon: Coupon) => void;
  onToggleCoupon: (couponId: string) => void;
  onDeleteCoupon: (couponId: string) => void;
  onSaveSettings: (settings: StoreSettings) => void;
  onSaveAboutContent: (content: AboutContent) => Promise<{ ok: boolean; error?: string }> | void;
  onResetDemoData: () => void;
  gmailConnected: boolean;
  gmailUserEmail: string | null;
  gmailConnecting: boolean;
  gmailError: string | null;
  onConnectGmail: () => void;
  onDisconnectGmail: () => void;
  onSendTestGmail: (recipient: string) => Promise<{ ok: boolean; error?: string }>;
  onSendOrderViaGmail: (order: Order) => Promise<{ ok: boolean; error?: string }>;
  supabaseStatus: SupabaseStatus;
  supabaseAdminEmail: string | null;
  supabaseSigningIn: boolean;
  supabaseAuthError: string | null;
  onSupabaseSignIn: (email: string, password: string) => Promise<boolean>;
  onSupabaseSignOut: () => Promise<void>;
  onUploadImage: (file: File, folderPath: string) => Promise<{ url: string | null; error: string | null }>;
}

type AdminTab = 'overview' | 'products' | 'orders' | 'coupons' | 'about' | 'seo' | 'settings';
type StockFilter = 'all' | 'low_stock' | 'out_of_stock' | 'preorder';

const CATEGORIES: ProductCategory[] = [
  'Trending Product',
  'Combo Offer',
  'Pre-Order Products',
  'T-Shirt',
  'Bags',
  'Jewelry',
  'Lifestyle Product',
  'Electronic Gadget',
  'Toy',
];
const ORDER_STATUSES: OrderStatus[] = ALL_ORDER_STATUSES;

const PRESET_COLORS: Array<{ name: string; hex: string }> = [
  { name: 'Black', hex: '#171717' },
  { name: 'White', hex: '#FFFFFF' },
  { name: 'Cream', hex: '#F5EFE6' },
  { name: 'Navy', hex: '#1E3A5F' },
  { name: 'Olive', hex: '#556B2F' },
  { name: 'Brown', hex: '#7C4A27' },
  { name: 'Maroon', hex: '#7F1D1D' },
  { name: 'Gold', hex: '#D4AF37' },
  { name: 'Silver', hex: '#C0C0C0' },
  { name: 'Rose Gold', hex: '#E0A899' },
  { name: 'Pink', hex: '#EC4899' },
  { name: 'Sky Blue', hex: '#38BDF8' },
];

function statusBadgeStyle(status: OrderStatus): string {
  switch (status) {
    case 'Delivered':
    case 'Completed':
      return 'bg-[#EEF4F2] text-[#16423C]';
    case 'Confirmed':
    case 'Pre-Order Confirmed':
      return 'bg-sky-50 text-sky-800';
    case 'Shipped':
    case 'Pre-Order Processing':
    case 'Ready for Delivery':
      return 'bg-indigo-50 text-indigo-800';
    case 'Pre-Order Payment Submitted':
      return 'bg-violet-50 text-violet-800';
    case 'Cancelled':
      return 'bg-red-50 text-red-700';
    default:
      return 'bg-amber-50 text-amber-800';
  }
}

function verificationBadgeStyle(status?: PaymentVerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'bg-[#EEF4F2] text-[#16423C]';
    case 'submitted':
      return 'bg-violet-50 text-violet-800';
    case 'rejected':
      return 'bg-red-50 text-red-700';
    case 'info_requested':
      return 'bg-amber-50 text-amber-800';
    case 'pending':
      return 'bg-amber-50 text-amber-800';
    default:
      return 'bg-neutral-100 text-neutral-600';
  }
}

export function AdminPanel({
  products,
  orders,
  coupons,
  settings,
  aboutContent,
  onExitAdmin,
  onSaveProduct,
  onAdjustProductStock,
  onBulkImportProducts,
  onDeleteProduct,
  onUpdateOrderStatus,
  onVerifyOrderPayment,
  onUpdateOrderCourier,
  onDeleteOrder,
  onAddCoupon,
  onToggleCoupon,
  onDeleteCoupon,
  onSaveSettings,
  onSaveAboutContent,
  onResetDemoData,
  gmailConnected,
  gmailUserEmail,
  gmailConnecting,
  gmailError,
  onConnectGmail,
  onDisconnectGmail,
  onSendTestGmail,
  onSendOrderViaGmail,
  supabaseStatus,
  supabaseAdminEmail,
  supabaseSigningIn,
  supabaseAuthError,
  onSupabaseSignIn,
  onSupabaseSignOut,
  onUploadImage,
}: AdminPanelProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [sbEmail, setSbEmail] = useState(settings.supportEmail || 'joyrahmanr@gmail.com');
  const [sbPassword, setSbPassword] = useState('');
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'All'>('All');
  const [inspectingOrder, setInspectingOrder] = useState<Order | null>(null);
  const [paymentNoteDraft, setPaymentNoteDraft] = useState('');
  const [courierDraftName, setCourierDraftName] = useState('Steadfast');
  const [courierDraftCode, setCourierDraftCode] = useState('');
  const [copiedProductId, setCopiedProductId] = useState<string | null>(null);
  const [copiedCatalogUrl, setCopiedCatalogUrl] = useState(false);

  // Product editor modal
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);

  // Bulk CSV upload modal (Products)
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvFileName, setCsvFileName] = useState('');
  const [csvResult, setCsvResult] = useState<BulkCSVResult | null>(null);
  const [csvTargetCategory, setCsvTargetCategory] = useState<ProductCategory | null>(null);
  const [selectedAdminCategory, setSelectedAdminCategory] = useState<ProductCategory | 'All'>('All');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  // Hero Trending Slider Bulk CSV Import modal
  const [heroCsvModalOpen, setHeroCsvModalOpen] = useState(false);
  const [heroCsvFileName, setHeroCsvFileName] = useState('');
  const [heroCsvRawText, setHeroCsvRawText] = useState('');
  const [heroCsvMode, setHeroCsvMode] = useState<'append' | 'replace'>('append');
  const [heroCsvReplaceConfirmed, setHeroCsvReplaceConfirmed] = useState(false);
  const [heroCsvReport, setHeroCsvReport] = useState<string | null>(null);

  // Coupon form
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponType, setNewCouponType] = useState<'percent' | 'fixed'>('percent');
  const [newCouponValue, setNewCouponValue] = useState('10');
  const [newCouponMin, setNewCouponMin] = useState('1500');
  const [newCouponDesc, setNewCouponDesc] = useState('');

  // Settings draft
  const [draftSettings, setDraftSettings] = useState<StoreSettings>(settings);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [confirmTestEmail, setConfirmTestEmail] = useState(false);
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [confirmOrderEmail, setConfirmOrderEmail] = useState(false);
  const [sendingOrderEmail, setSendingOrderEmail] = useState(false);
  const [notifyStatus, setNotifyStatus] = useState<{
    emailConfigured: boolean;
    emailProvider: string | null;
    whatsappConfigured: boolean;
    whatsappProvider: string | null;
  } | null>(null);

  useEffect(() => {
    if (!unlocked || tab !== 'settings') return;
    let active = true;
    fetch('/api/orders/notify-status')
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        return res.ok && ct.includes('application/json') ? res.json() : null;
      })
      .then((data) => {
        if (active && data) setNotifyStatus(data);
      })
      .catch(() => {
        if (active) setNotifyStatus(null);
      });
    return () => {
      active = false;
    };
  }, [unlocked, tab]);

  // Analytics KPIs
  const metrics = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'Cancelled');
    const revenue = validOrders.reduce((s, o) => s + o.total, 0);
    const pendingCount = orders.filter(
      (o) =>
        o.status === 'Pending' ||
        o.status === 'Pre-Order Pending Payment' ||
        o.status === 'Pre-Order Payment Submitted'
    ).length;
    const codOrders = orders.filter((o) => o.paymentMethod === 'Cash on Delivery').length;
    const waOrders = orders.filter((o) => o.paymentMethod === 'WhatsApp Order').length;
    const lowStock = products.filter((p) => {
      const st = getProductStockStatus(p);
      return st === 'low_stock' || st === 'out_of_stock';
    });
    const outOfStockCount = products.filter((p) => getProductStockStatus(p) === 'out_of_stock').length;

    const byCategory = CATEGORIES.map((cat) => {
      const catRevenue = validOrders.reduce((sum, o) => {
        const itemsVal = o.items.reduce((isum, item) => {
          const prod = products.find((p) => p.id === item.productId);
          return prod?.category === cat ? isum + item.price * item.quantity : isum;
        }, 0);
        return sum + itemsVal;
      }, 0);
      return { category: cat, revenue: catRevenue };
    });

    const maxCatRev = Math.max(1, ...byCategory.map((b) => b.revenue));
    return {
      revenue,
      pendingCount,
      codOrders,
      waOrders,
      lowStock,
      outOfStockCount,
      byCategory,
      maxCatRev,
    };
  }, [orders, products]);

  const heroCsvPreview = useMemo(() => {
    if (!heroCsvRawText.trim()) return null;
    return parseHeroSlidesCSV(heroCsvRawText, draftSettings.heroSlides, products, heroCsvMode);
  }, [heroCsvRawText, draftSettings.heroSlides, products, heroCsvMode]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      const statusOk = orderStatusFilter === 'All' || o.status === orderStatusFilter;
      const queryOk =
        !q ||
        o.id.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.phone.includes(q) ||
        o.district.toLowerCase().includes(q);
      return statusOk && queryOk;
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const openNewProductEditor = (presetCategory?: ProductCategory) => {
    const chosenCategory: ProductCategory =
      presetCategory ??
      (selectedAdminCategory !== 'All' ? selectedAdminCategory : 'Lifestyle Product');
    const id = `prod-${Date.now()}`;
    const prefix = chosenCategory.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'NEW';
    const defaultImgs: ProductImage[] = [
      { id: `${id}-1`, url: '', alt: 'Primary product view', label: 'Full View' },
      { id: `${id}-2`, url: '', alt: 'Detail angle', label: 'Detail View' },
      { id: `${id}-3`, url: '', alt: 'Texture close-up', label: 'Texture' },
      { id: `${id}-4`, url: '', alt: 'Packaging or styling', label: 'Angle 4' },
      { id: `${id}-5`, url: '', alt: 'Specifications & Care card', label: 'Spec & Care', isSpecCard: true },
    ];
    setIsNewProduct(true);
    setEditingProduct({
      id,
      sku: `ER-${prefix}-${Math.floor(100 + Math.random() * 899)}`,
      title: '',
      subtitle: '',
      category: chosenCategory,
      price: chosenCategory === 'T-Shirt' ? 850 : 1850,
      stock: 15,
      lowStockThreshold: 5,
      allowBackorders: false,
      isPreOrder: chosenCategory === 'Pre-Order Products',
      origin: 'Dhaka, Bangladesh',
      fabric: 'Quality checked by Erisbd.store',
      description: '',
      careInstructions: ['Keep clean and dry when not in use', 'Eligible for 7-day easy exchange'],
      highlights: ['Curated by Erisbd.store', 'Cash on Delivery available'],
      specs: [
        { label: 'Category', value: chosenCategory },
        { label: 'Origin', value: 'Dhaka, Bangladesh' },
      ],
      variants:
        chosenCategory === 'T-Shirt'
          ? [
              { id: `${id}-v1`, label: 'M', skuSuffix: 'M', stock: 5 },
              { id: `${id}-v2`, label: 'L', skuSuffix: 'L', stock: 5 },
              { id: `${id}-v3`, label: 'XL', skuSuffix: 'XL', stock: 5 },
            ]
          : [
              { id: `${id}-v1`, label: 'Standard', skuSuffix: 'STD', stock: 10 },
              { id: `${id}-v2`, label: 'Large', skuSuffix: 'LG', stock: 5 },
            ],
      colors: [],
      images: defaultImgs,
      featured: chosenCategory === 'Trending Product',
      tag:
        chosenCategory === 'Pre-Order Products'
          ? 'Pre-Order'
          : chosenCategory === 'Trending Product'
          ? 'Trending'
          : chosenCategory === 'Combo Offer'
          ? 'Combo Offer'
          : 'New Arrival',
      createdAt: new Date().toISOString(),
    });
  };

  const openCsvModal = (targetCategory?: ProductCategory | null) => {
    setCsvTargetCategory(targetCategory ?? null);
    setCsvFileName('');
    setCsvResult(null);
    setCsvModalOpen(true);
  };

  const handleCSVFilesSelect = (fileList: FileList | File[], categoryOverride?: ProductCategory | null) => {
    const csvFiles = Array.from(fileList).filter(
      (f) => f.name.toLowerCase().endsWith('.csv') || f.type === 'text/csv'
    );
    if (csvFiles.length === 0) {
      setCsvFileName('No .csv files found');
      setCsvResult({ products: [], errors: ['Please choose one or more .csv files (or a folder containing CSV files).'] });
      return;
    }

    setCsvFileName(
      csvFiles.length === 1
        ? csvFiles[0].name
        : `${csvFiles.length} CSV files selected`
    );

    const activeOverride = categoryOverride !== undefined ? categoryOverride : csvTargetCategory;
    Promise.all(
      csvFiles.map(
        (file) =>
          new Promise<{ name: string; text: string }>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve({ name: file.name, text: typeof reader.result === 'string' ? reader.result : '' });
            reader.onerror = () => resolve({ name: file.name, text: '' });
            reader.readAsText(file);
          })
      )
    ).then((loaded) => {
      const mergedProducts: Product[] = [];
      const mergedErrors: string[] = [];
      loaded.forEach((entry, fIdx) => {
        const res = parseProductsCSV(entry.text, activeOverride ?? undefined);
        res.products.forEach((prod, pIdx) => {
          mergedProducts.push({
            ...prod,
            id: `${prod.id}-f${fIdx}-${pIdx}`,
          });
        });
        res.errors.forEach((err) => {
          mergedErrors.push(loaded.length > 1 ? `${entry.name} — ${err}` : err);
        });
      });
      setCsvResult({ products: mergedProducts, errors: mergedErrors });
    });
  };

  const handleConfirmCSVImport = () => {
    if (!csvResult || csvResult.products.length === 0) return;
    onBulkImportProducts(csvResult.products);
    setCsvModalOpen(false);
    setCsvFileName('');
    setCsvResult(null);
  };

  const categoryProducts = useMemo(() => {
    const byCat =
      selectedAdminCategory === 'All'
        ? products
        : selectedAdminCategory === 'Trending Product'
        ? products.filter((p) => p.featured || p.category === 'Trending Product')
        : products.filter((p) => p.category === selectedAdminCategory);
    if (stockFilter === 'all') return byCat;
    if (stockFilter === 'preorder') {
      return byCat.filter((p) => Boolean(p.isPreOrder) || p.category === 'Pre-Order Products');
    }
    return byCat.filter((p) => getProductStockStatus(p) === stockFilter);
  }, [products, selectedAdminCategory, stockFilter]);

  const hiddenCategories = settings.hiddenCategories ?? [];

  const toggleCategoryVisibility = (category: ProductCategory) => {
    const isHidden = hiddenCategories.includes(category);
    const nextHidden = isHidden
      ? hiddenCategories.filter((c) => c !== category)
      : [...hiddenCategories, category];
    const nextSettings: StoreSettings = {
      ...settings,
      hiddenCategories: nextHidden,
    };
    setDraftSettings((curr) => ({ ...curr, hiddenCategories: nextHidden }));
    onSaveSettings(nextSettings);
  };

  const handleImageUpload = async (slotIndex: number, file: File) => {
    if (!editingProduct) return;
    setUploadError(null);

    if (supabaseStatus === 'connected' && supabaseAdminEmail) {
      const slotKey = `prod-${slotIndex}`;
      setUploadingSlot(slotKey);
      const folder = `${slugifyCategory(editingProduct.category)}/${editingProduct.id}`;
      const res = await onUploadImage(file, folder);
      setUploadingSlot(null);
      if (res.error || !res.url) {
        setUploadError(res.error || 'Image upload failed. Please try again.');
        return;
      }
      setEditingProduct((curr) => {
        if (!curr) return curr;
        const nextImages = [...curr.images];
        nextImages[slotIndex] = {
          ...nextImages[slotIndex],
          url: res.url!,
          isSpecCard: false,
        };
        return { ...curr, images: nextImages };
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const nextImages = [...editingProduct.images];
      nextImages[slotIndex] = {
        ...nextImages[slotIndex],
        url: dataUrl,
        isSpecCard: false,
      };
      setEditingProduct({ ...editingProduct, images: nextImages });
    };
    reader.readAsDataURL(file);
  };

  const handleProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || !editingProduct.title.trim()) return;
    const isPreOrder =
      Boolean(editingProduct.isPreOrder) || editingProduct.category === 'Pre-Order Products';
    const syncedCategory: ProductCategory = isPreOrder
      ? 'Pre-Order Products'
      : editingProduct.category === 'Pre-Order Products'
      ? 'Lifestyle Product'
      : editingProduct.category;
    const totalVariantStock = editingProduct.variants.reduce((s, v) => s + Math.max(0, v.stock), 0);
    onSaveProduct({
      ...editingProduct,
      title: editingProduct.title.trim(),
      category: syncedCategory,
      isPreOrder,
      lowStockThreshold: Math.max(0, Number(editingProduct.lowStockThreshold ?? 5)),
      allowBackorders: Boolean(editingProduct.allowBackorders),
      stock: editingProduct.variants.length > 0 ? totalVariantStock : Math.max(0, editingProduct.stock),
      colors: (editingProduct.colors ?? [])
        .filter((c) => c.name.trim())
        .map((c) => ({ ...c, name: c.name.trim() })),
      images: editingProduct.images.filter((img) => img.url.trim() || img.isSpecCard),
    });
    setEditingProduct(null);
  };

  const handleAddCouponSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = newCouponCode.trim().toUpperCase();
    const val = Number(newCouponValue);
    if (!code || !Number.isFinite(val) || val <= 0) return;
    onAddCoupon({
      id: `cpn-${Date.now()}`,
      code,
      type: newCouponType,
      value: val,
      minSubtotal: Math.max(0, Number(newCouponMin) || 0),
      active: true,
      description:
        newCouponDesc.trim() ||
        (newCouponType === 'percent'
          ? `${val}% off orders over ${formatBDT(Number(newCouponMin) || 0)}`
          : `${formatBDT(val)} off orders over ${formatBDT(Number(newCouponMin) || 0)}`),
    });
    setNewCouponCode('');
    setNewCouponDesc('');
  };

  const isAuthorized =
    supabaseStatus === 'connected' ? Boolean(supabaseAdminEmail) : unlocked;

  if (!isAuthorized) {
    return (
      <div className="min-h-[80vh] bg-[#FAFAFA] px-4 py-16 flex items-center justify-center">
        <div className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-8 shadow-sm">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#EEF4F2] text-[#16423C]">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-medium text-neutral-950">
            Admin Panel
          </h1>

          {supabaseStatus === 'connected' ? (
            <>
              <p className="mt-1 text-sm text-neutral-500">
                Sign in with your Supabase admin account to manage live products, photos, orders, and settings.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await onSupabaseSignIn(sbEmail, sbPassword);
                  if (ok) {
                    setSbPassword('');
                    setUnlocked(true);
                  }
                }}
                className="mt-6 space-y-3"
              >
                <div>
                  <label className="block text-xs font-medium text-neutral-700">
                    Admin Email
                  </label>
                  <input
                    type="email"
                    required
                    value={sbEmail}
                    onChange={(e) => setSbEmail(e.target.value)}
                    placeholder="joyrahmanr@gmail.com"
                    className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={sbPassword}
                    onChange={(e) => setSbPassword(e.target.value)}
                    placeholder="Enter Supabase password"
                    className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm"
                  />
                </div>
                {supabaseAuthError && (
                  <p className="text-xs text-red-600">{supabaseAuthError}</p>
                )}
                <button
                  type="submit"
                  disabled={supabaseSigningIn}
                  className="h-10 w-full rounded-md bg-[#16423C] text-sm font-medium text-white hover:bg-[#0F2F2B] disabled:opacity-60"
                >
                  {supabaseSigningIn ? 'Signing in...' : 'Sign In to Dashboard'}
                </button>
              </form>
              <p className="mt-4 rounded-md bg-[#FAFAFA] p-3 text-xs text-neutral-500">
                First time? Create your admin user (<span className="font-medium text-neutral-700">joyrahmanr@gmail.com</span>) inside Supabase Dashboard → Authentication → Users.
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-neutral-500">
                Enter your store PIN to manage products, 5-photo galleries, orders, and settings.
              </p>
              {supabaseStatus === 'needs_schema' && (
                <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  Supabase is linked. Run <span className="font-mono font-medium">supabase/schema.sql</span> once in your Supabase SQL Editor to turn on live database sync and image uploads.
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (pinInput.trim() === settings.adminPin) {
                    setUnlocked(true);
                    setPinError('');
                  } else {
                    setPinError('Incorrect PIN. Please try again.');
                  }
                }}
                className="mt-6 space-y-3"
              >
                <div>
                  <label className="block text-xs font-medium text-neutral-700">Admin PIN</label>
                  <input
                    type="password"
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value);
                      setPinError('');
                    }}
                    placeholder="Enter Admin PIN"
                    className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm tabular-nums tracking-widest"
                  />
                </div>
                {pinError && <p className="text-xs text-red-600">{pinError}</p>}
                <button
                  type="submit"
                  className="h-10 w-full rounded-md bg-[#16423C] text-sm font-medium text-white hover:bg-[#0F2F2B]"
                >
                  Sign In to Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => setUnlocked(true)}
                  className="h-10 w-full rounded-md border border-neutral-300 bg-white text-sm font-medium text-neutral-800 hover:bg-neutral-50"
                >
                  Quick Demo Access
                </button>
              </form>
            </>
          )}

          <button
            type="button"
            onClick={onExitAdmin}
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to Storefront
          </button>
        </div>
      </div>
    );
  }

  const navTabs: { id: AdminTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    {
      id: 'products',
      label: 'Products',
      icon: <Package className="h-4 w-4" />,
      count: products.length,
    },
    {
      id: 'orders',
      label: 'Orders',
      icon: <ShoppingBag className="h-4 w-4" />,
      count: metrics.pendingCount > 0 ? metrics.pendingCount : undefined,
    },
    { id: 'coupons', label: 'Coupons', icon: <Tag className="h-4 w-4" />, count: coupons.length },
    { id: 'about', label: 'About Us', icon: <FileText className="h-4 w-4" /> },
    { id: 'seo', label: 'SEO', icon: <Search className="h-4 w-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-[85vh] bg-[#FAFAFA]">
      <div className="mx-auto flex max-w-[1440px] flex-col lg:flex-row">
        {/* Sidebar */}
        <aside className="border-b border-neutral-200 bg-white lg:min-h-[85vh] lg:w-60 lg:shrink-0 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
            <div>
              <p className="font-display text-lg font-semibold text-neutral-950">Store Admin</p>
              <p className="text-xs text-neutral-500">{settings.storeName}</p>
            </div>
            <button
              type="button"
              onClick={onExitAdmin}
              className="rounded border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 lg:hidden"
            >
              Store
            </button>
          </div>

          <nav className="flex gap-1 overflow-x-auto p-3 lg:flex-col">
            {navTabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex h-10 items-center justify-between gap-2 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#16423C] text-white'
                      : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    {item.icon}
                    {item.label}
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`text-xs tabular-nums ${
                        active ? 'text-white/80' : 'text-neutral-400'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="hidden border-t border-neutral-200 p-4 lg:block space-y-2">
            <button
              type="button"
              onClick={onExitAdmin}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-neutral-300 bg-white text-xs font-medium text-neutral-800 hover:bg-neutral-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              View Live Storefront
            </button>
            <p className="text-[11px] leading-relaxed text-neutral-400">
              All changes save automatically in your browser and update the storefront live.
            </p>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-neutral-500">Dashboard Summary</p>
                  <h1 className="mt-1 font-display text-3xl font-medium text-neutral-950">
                    Store Overview
                  </h1>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => exportOrdersToCSV(orders)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Orders CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('products');
                      openNewProductEditor();
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#16423C] px-3 text-xs font-medium text-white hover:bg-[#0F2F2B]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Product
                  </button>
                </div>
              </div>

              {/* 4-column Tabular KPI Strip */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-lg border border-neutral-200 bg-white p-5">
                  <p className="text-xs text-neutral-500">Total Revenue (Excl. Cancelled)</p>
                  <p className="mt-2 font-display text-3xl font-medium tabular-nums text-neutral-950">
                    {formatBDT(metrics.revenue)}
                  </p>
                  <p className="mt-1 text-xs text-neutral-400">Across {orders.length} total orders</p>
                </div>
                <div className="rounded-lg border border-neutral-200 bg-white p-5">
                  <p className="text-xs text-neutral-500">Pending Confirmation</p>
                  <p className="mt-2 font-display text-3xl font-medium tabular-nums text-neutral-950">
                    {metrics.pendingCount}
                  </p>
                  <p className="mt-1 text-xs text-neutral-400">Awaiting call/dispatch</p>
                </div>
                <div className="rounded-lg border border-neutral-200 bg-white p-5">
                  <p className="text-xs text-neutral-500">COD / WhatsApp Orders</p>
                  <p className="mt-2 font-display text-3xl font-medium tabular-nums text-neutral-950">
                    {metrics.codOrders} / {metrics.waOrders}
                  </p>
                  <p className="mt-1 text-xs text-neutral-400">Primary BD checkout channels</p>
                </div>
                <div className="rounded-lg border border-neutral-200 bg-white p-5">
                  <p className="text-xs text-neutral-500">Catalog Products</p>
                  <p className="mt-2 font-display text-3xl font-medium tabular-nums text-neutral-950">
                    {products.length}
                  </p>
                  <p className="mt-1 text-xs text-neutral-400">
                    {metrics.lowStock.length} low / out of stock ({metrics.outOfStockCount} out)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                {/* Category Revenue Chart */}
                <div className="rounded-lg border border-neutral-200 bg-white p-6 xl:col-span-5">
                  <h2 className="font-sans text-sm font-semibold text-neutral-950">
                    Revenue by Category
                  </h2>
                  <p className="mt-0.5 text-xs text-neutral-500">Live breakdown from orders</p>
                  <div className="mt-6 space-y-4">
                    {metrics.byCategory.map((row) => (
                      <div key={row.category}>
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-neutral-700">{row.category}</span>
                          <span className="font-mono tabular-nums text-neutral-900">
                            {formatBDT(row.revenue)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-neutral-100">
                          <div
                            className="h-full rounded-full bg-[#16423C] transition-all duration-300"
                            style={{
                              width: `${Math.round((row.revenue / metrics.maxCatRev) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recent Orders */}
                <div className="rounded-lg border border-neutral-200 bg-white p-6 xl:col-span-7">
                  <div className="flex items-center justify-between">
                    <h2 className="font-sans text-sm font-semibold text-neutral-950">
                      Recent Orders
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('orders')}
                      className="text-xs font-medium text-[#16423C] hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-neutral-200 text-xs text-neutral-500">
                        <tr>
                          <th className="py-2 pr-3 font-medium">Order</th>
                          <th className="py-2 px-3 font-medium">Customer</th>
                          <th className="py-2 px-3 font-medium">District</th>
                          <th className="py-2 px-3 font-medium text-right">Total</th>
                          <th className="py-2 pl-3 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {orders.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-10 text-center text-xs text-neutral-500">
                              No real orders yet. Customer checkout and WhatsApp orders will appear here.
                            </td>
                          </tr>
                        ) : (
                          orders.slice(0, 5).map((o) => (
                            <tr key={o.id} className="hover:bg-neutral-50/70">
                              <td className="py-2.5 pr-3 font-mono text-xs font-medium text-neutral-900">
                                {o.id}
                              </td>
                              <td className="py-2.5 px-3 text-xs text-neutral-800">
                                {o.customerName}
                              </td>
                              <td className="py-2.5 px-3 text-xs text-neutral-500">{o.district}</td>
                              <td className="py-2.5 px-3 text-right font-medium text-xs tabular-nums text-neutral-950">
                                {formatBDT(o.total)}
                              </td>
                              <td className="py-2.5 pl-3">
                                <select
                                  value={o.status}
                                  onChange={(e) =>
                                    onUpdateOrderStatus(o.id, e.target.value as OrderStatus)
                                  }
                                  className={`rounded px-2 py-1 text-xs font-medium ${statusBadgeStyle(o.status)}`}
                                >
                                  {ORDER_STATUSES.map((st) => (
                                    <option key={st} value={st}>
                                      {st}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PRODUCTS */}
          {tab === 'products' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  {selectedAdminCategory !== 'All' && (
                    <button
                      type="button"
                      onClick={() => setSelectedAdminCategory('All')}
                      className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-[#16423C] hover:underline"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      All Categories
                    </button>
                  )}
                  <h1 className="font-display text-3xl font-medium text-neutral-950">
                    {selectedAdminCategory === 'All'
                      ? `Products (${products.length})`
                      : `${selectedAdminCategory} (${categoryProducts.length})`}
                  </h1>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openCsvModal(selectedAdminCategory === 'All' ? null : selectedAdminCategory)
                    }
                    className="inline-flex h-10 items-center gap-2 rounded-md border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-[#16423C]" />
                    {selectedAdminCategory === 'All'
                      ? 'Bulk CSV Upload'
                      : `Upload ${selectedAdminCategory} CSV`}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openNewProductEditor(
                        selectedAdminCategory === 'All' ? undefined : selectedAdminCategory
                      )
                    }
                    className="inline-flex h-10 items-center gap-2 rounded-md bg-[#16423C] px-4 text-sm font-medium text-white hover:bg-[#0F2F2B]"
                  >
                    <Plus className="h-4 w-4" />
                    {selectedAdminCategory === 'All'
                      ? 'Add Product'
                      : `Add ${selectedAdminCategory}`}
                  </button>
                </div>
              </div>

              {/* Category Folder Grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {CATEGORIES.map((category) => {
                  const active = selectedAdminCategory === category;
                  const isHidden = hiddenCategories.includes(category);
                  const count =
                    category === 'Trending Product'
                      ? products.filter((p) => p.featured || p.category === 'Trending Product')
                          .length
                      : products.filter((p) => p.category === category).length;

                  return (
                    <div
                      key={category}
                      className={`flex flex-col rounded-lg border transition-colors ${
                        active
                          ? 'border-[#16423C] bg-[#EEF4F2]'
                          : isHidden
                          ? 'border-neutral-200 bg-neutral-50/80'
                          : 'border-neutral-200 bg-white hover:border-neutral-400'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedAdminCategory(active ? 'All' : category)}
                        className="flex flex-1 flex-col items-start p-3.5 text-left"
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          {active ? (
                            <FolderOpen className="h-5 w-5 text-[#16423C]" />
                          ) : (
                            <Folder
                              className={`h-5 w-5 ${isHidden ? 'text-neutral-300' : 'text-neutral-500'}`}
                            />
                          )}
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${
                              active
                                ? 'bg-[#16423C] text-white'
                                : 'bg-neutral-100 text-neutral-700'
                            }`}
                          >
                            {count}
                          </span>
                        </div>
                        <p
                          className={`mt-3 text-sm font-semibold ${
                            isHidden ? 'text-neutral-400 line-through' : 'text-neutral-950'
                          }`}
                        >
                          {category}
                        </p>
                        <p className="mt-0.5 text-[11px] text-neutral-500">
                          {active ? 'Viewing category' : 'Click to open'}
                        </p>
                      </button>

                      <div className="flex items-center justify-between border-t border-neutral-200/80 px-3.5 py-2">
                        <span
                          className={`text-[11px] font-medium ${
                            isHidden ? 'text-neutral-400' : 'text-[#16423C]'
                          }`}
                        >
                          {isHidden ? 'Hidden' : 'Visible'}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={!isHidden}
                          aria-label={`${isHidden ? 'Show' : 'Hide'} ${category} on storefront`}
                          onClick={() => toggleCategoryVisibility(category)}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            isHidden ? 'bg-neutral-300' : 'bg-[#16423C]'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                              isHidden ? 'translate-x-1' : 'translate-x-4.5'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Inventory Status Filter Chips */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: 'All Stock' },
                    { id: 'low_stock', label: `Low Stock (${products.filter((p) => getProductStockStatus(p) === 'low_stock').length})` },
                    { id: 'out_of_stock', label: `Out of Stock (${metrics.outOfStockCount})` },
                    { id: 'preorder', label: `Pre-Order (${products.filter((p) => Boolean(p.isPreOrder) || p.category === 'Pre-Order Products').length})` },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setStockFilter(chip.id)}
                    className={`h-8 rounded-md px-3 text-xs font-medium transition-colors ${
                      stockFilter === chip.id
                        ? 'bg-[#16423C] text-white'
                        : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              <div className="overflow-hidden rounded-lg border border-neutral-200 bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-neutral-200 bg-[#FAFAFA] text-xs text-neutral-500">
                      <tr>
                        <th className="py-3 pl-5 pr-3 font-medium">Product</th>
                        <th className="py-3 px-3 font-medium">Category</th>
                        <th className="py-3 px-3 font-medium text-right">Price</th>
                        <th className="py-3 px-3 font-medium text-right">Stock</th>
                        <th className="py-3 px-3 font-medium text-center">Images</th>
                        <th className="py-3 pl-3 pr-5 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200">
                      {categoryProducts.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-12 text-center">
                            <p className="text-sm font-medium text-neutral-900">
                              No products in {selectedAdminCategory} yet
                            </p>
                            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  openNewProductEditor(
                                    selectedAdminCategory === 'All'
                                      ? undefined
                                      : selectedAdminCategory
                                  )
                                }
                                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#16423C] px-4 text-xs font-medium text-white hover:bg-[#0F2F2B]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Add One Product
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openCsvModal(
                                    selectedAdminCategory === 'All'
                                      ? null
                                      : selectedAdminCategory
                                  )
                                }
                                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-4 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                              >
                                <FileSpreadsheet className="h-3.5 w-3.5 text-[#16423C]" />
                                Upload CSV Folder
                              </button>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        categoryProducts.map((product) => (
                          <tr key={product.id} className="hover:bg-neutral-50/70">
                            <td className="py-3 pl-5 pr-3">
                              <div className="flex items-center gap-3">
                                <div className="h-12 w-16 shrink-0 overflow-hidden rounded border border-neutral-200 bg-[#F5F5F3]">
                                  {product.images[0] && (
                                    <ProductMedia image={product.images[0]} product={product} compact />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <p className="truncate font-medium text-neutral-950">
                                      {product.title}
                                    </p>
                                    {(product.isPreOrder || product.category === 'Pre-Order Products') && (
                                      <span className="shrink-0 rounded bg-[#16423C] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                        PRE-ORDER
                                      </span>
                                    )}
                                  </div>
                                  <p className="font-mono text-xs text-neutral-500">{product.sku}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-xs text-neutral-600">{product.category}</td>
                            <td className="py-3 px-3 text-right font-medium tabular-nums text-neutral-950">
                              {formatBDT(product.price)}
                            </td>
                            <td className="py-3 px-3 text-right text-xs tabular-nums">
                              {(() => {
                                const st = getProductStockStatus(product);
                                const badgeClass =
                                  st === 'preorder'
                                    ? 'bg-[#EEF4F2] text-[#16423C]'
                                    : st === 'out_of_stock'
                                    ? 'bg-red-50 text-red-700'
                                    : st === 'low_stock'
                                    ? 'bg-amber-50 text-amber-800'
                                    : 'bg-emerald-50 text-emerald-800';
                                const label =
                                  st === 'preorder'
                                    ? 'Pre-Order'
                                    : st === 'out_of_stock'
                                    ? 'Out of Stock'
                                    : st === 'low_stock'
                                    ? 'Low Stock'
                                    : 'In Stock';
                                return (
                                  <div className="inline-flex flex-col items-end gap-1">
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => onAdjustProductStock(product.id, -1)}
                                        aria-label={`Decrease stock for ${product.title}`}
                                        className="flex h-6 w-6 items-center justify-center rounded border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100"
                                      >
                                        <Minus className="h-3 w-3" />
                                      </button>
                                      <span className="min-w-[2ch] text-center font-semibold text-neutral-900">
                                        {product.stock}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => onAdjustProductStock(product.id, 1)}
                                        aria-label={`Increase stock for ${product.title}`}
                                        className="flex h-6 w-6 items-center justify-center rounded border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100"
                                      >
                                        <Plus className="h-3 w-3" />
                                      </button>
                                    </div>
                                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${badgeClass}`}>
                                      {label}
                                    </span>
                                  </div>
                                );
                              })()}
                            </td>
                            <td className="py-3 px-3 text-center text-xs tabular-nums text-neutral-600">
                              {product.images.length} / 5
                            </td>
                            <td className="py-3 pl-3 pr-5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await navigator.clipboard.writeText(
                                        buildProductShareUrl(product)
                                      );
                                      setCopiedProductId(product.id);
                                      setTimeout(() => setCopiedProductId(null), 2000);
                                    } catch {
                                      // Ignore clipboard failures
                                    }
                                  }}
                                  title="Copy shareable link for Facebook Ads"
                                  aria-label={`Copy share link for ${product.title}`}
                                  className="rounded p-2 text-neutral-600 hover:bg-neutral-100 hover:text-[#16423C]"
                                >
                                  {copiedProductId === product.id ? (
                                    <Check className="h-4 w-4 text-[#15803D]" />
                                  ) : (
                                    <Link2 className="h-4 w-4" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsNewProduct(false);
                                    const padded = [...product.images];
                                    while (padded.length < 5) {
                                      padded.push({
                                        id: `${product.id}-slot-${padded.length + 1}`,
                                        url: '',
                                        alt: `${product.title} image ${padded.length + 1}`,
                                        label: `Angle ${padded.length + 1}`,
                                      });
                                    }
                                    setEditingProduct({
                                      ...product,
                                      images: padded.slice(0, 5),
                                      variants: [...product.variants],
                                      colors: Array.isArray(product.colors) ? [...product.colors] : [],
                                    });
                                  }}
                                  aria-label={`Edit ${product.title}`}
                                  className="rounded p-2 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950"
                                >
                                  <Edit3 className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteProduct(product.id)}
                                  aria-label={`Delete ${product.title}`}
                                  className="rounded p-2 text-neutral-500 hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ORDERS */}
          {tab === 'orders' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-neutral-500">Order Fulfillment</p>
                  <h1 className="mt-1 font-display text-3xl font-medium text-neutral-950">
                    Orders ({filteredOrders.length})
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={() => exportOrdersToCSV(filteredOrders)}
                  className="inline-flex h-10 items-center gap-2 rounded-md border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
                >
                  <Download className="h-4 w-4" />
                  Export CSV
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search Order ID, name, phone, district..."
                  className="h-10 w-full max-w-xs rounded-md border border-neutral-300 bg-white px-3 text-sm"
                />
                <div className="flex items-center gap-1 overflow-x-auto">
                  {(['All', ...ORDER_STATUSES] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderStatusFilter(st)}
                      className={`h-9 rounded-md px-3 text-xs font-medium whitespace-nowrap ${
                        orderStatusFilter === st
                          ? 'bg-[#16423C] text-white'
                          : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-hidden rounded-lg border border-neutral-200 bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-neutral-200 bg-[#FAFAFA] text-xs text-neutral-500">
                      <tr>
                        <th className="py-3 pl-5 pr-3 font-medium">Order ID</th>
                        <th className="py-3 px-3 font-medium">Customer</th>
                        <th className="py-3 px-3 font-medium">District / Zone</th>
                        <th className="py-3 px-3 font-medium">Payment</th>
                        <th className="py-3 px-3 font-medium text-right">Total</th>
                        <th className="py-3 px-3 font-medium">Status</th>
                        <th className="py-3 pl-3 pr-5 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200">
                      {filteredOrders.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-sm text-neutral-500">
                            {orders.length === 0
                              ? 'No real orders yet. Customer orders placed via checkout or WhatsApp will appear here.'
                              : 'No orders match the current filter.'}
                          </td>
                        </tr>
                      ) : (
                        filteredOrders.map((order) => (
                          <tr key={order.id} className="hover:bg-neutral-50/70">
                            <td className="py-3 pl-5 pr-3 font-mono text-xs font-semibold text-neutral-950">
                              <div className="flex items-center gap-1.5">
                                <span>{order.id}</span>
                                {order.isPreOrder && (
                                  <span className="rounded bg-[#16423C] px-1.5 py-0.5 font-sans text-[10px] font-semibold text-white">
                                    PRE
                                  </span>
                                )}
                              </div>
                              <span className="block font-sans text-[11px] font-normal text-neutral-400">
                                {new Date(order.createdAt).toLocaleDateString('en-GB', {
                                  day: 'numeric',
                                  month: 'short',
                                })}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-xs">
                              <p className="font-medium text-neutral-900">{order.customerName}</p>
                              <p className="tabular-nums text-neutral-500">{order.phone}</p>
                            </td>
                            <td className="py-3 px-3 text-xs text-neutral-600">
                              <p>{order.district}</p>
                              <p className="text-[11px] text-neutral-400">{order.deliveryZone}</p>
                            </td>
                            <td className="py-3 px-3 text-xs text-neutral-700">
                              <p>{order.paymentMethod}</p>
                              {order.trxId && (
                                <span className="block font-mono text-[11px] text-neutral-500">
                                  {order.trxId}
                                </span>
                              )}
                              {order.paymentVerificationStatus &&
                                order.paymentVerificationStatus !== 'not_required' && (
                                  <span
                                    className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${verificationBadgeStyle(
                                      order.paymentVerificationStatus
                                    )}`}
                                  >
                                    {getPaymentVerificationLabel(order.paymentVerificationStatus)}
                                  </span>
                                )}
                            </td>
                            <td className="py-3 px-3 text-right font-semibold tabular-nums text-neutral-950">
                              {formatBDT(order.total)}
                              {order.isPreOrder && (order.advanceRequired ?? 0) > 0 && (
                                <span className="block text-[10px] font-normal text-[#16423C]">
                                  Adv: {formatBDT(order.advanceRequired ?? 0)}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <select
                                value={order.status}
                                onChange={(e) =>
                                  onUpdateOrderStatus(order.id, e.target.value as OrderStatus)
                                }
                                className={`rounded px-2.5 py-1 text-xs font-medium ${statusBadgeStyle(order.status)}`}
                              >
                                {ORDER_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                              {(order.courierName || order.trackingCode) && (
                                <span className="mt-1 block font-mono text-[10px] text-neutral-500">
                                  {order.courierName || 'Courier'}
                                  {order.trackingCode ? `: ${order.trackingCode}` : ''}
                                </span>
                              )}
                            </td>
                            <td className="py-3 pl-3 pr-5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInspectingOrder(order);
                                    setPaymentNoteDraft(order.paymentAdminNote || '');
                                    setCourierDraftName(order.courierName || 'Steadfast');
                                    setCourierDraftCode(order.trackingCode || '');
                                  }}
                                  aria-label={`Inspect order ${order.id}`}
                                  className="rounded p-2 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950"
                                >
                                  <Eye className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteOrder(order.id)}
                                  aria-label={`Delete order ${order.id}`}
                                  className="rounded p-2 text-neutral-400 hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* COUPONS */}
          {tab === 'coupons' && (
            <div className="space-y-6">
              <div>
                <p className="text-xs font-medium text-neutral-500">Promotions</p>
                <h1 className="mt-1 font-display text-3xl font-medium text-neutral-950">
                  Promo Codes
                </h1>
              </div>

              <form
                onSubmit={handleAddCouponSubmit}
                className="grid grid-cols-1 gap-3 rounded-lg border border-neutral-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
              >
                <div>
                  <label className="block text-xs font-medium text-neutral-700">Code</label>
                  <input
                    required
                    type="text"
                    value={newCouponCode}
                    onChange={(e) => setNewCouponCode(e.target.value)}
                    placeholder="EID15"
                    className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700">Type</label>
                  <select
                    value={newCouponType}
                    onChange={(e) => setNewCouponType(e.target.value as 'percent' | 'fixed')}
                    className="mt-1 h-10 w-full rounded-md border border-neutral-300 bg-white px-3 text-sm"
                  >
                    <option value="percent">Percent (%)</option>
                    <option value="fixed">Fixed Amount (৳)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700">Value</label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={newCouponValue}
                    onChange={(e) => setNewCouponValue(e.target.value)}
                    className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700">Min Subtotal (৳)</label>
                  <input
                    type="number"
                    min={0}
                    value={newCouponMin}
                    onChange={(e) => setNewCouponMin(e.target.value)}
                    className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="h-10 rounded-md bg-[#16423C] px-4 text-sm font-medium text-white hover:bg-[#0F2F2B]"
                >
                  Create Coupon
                </button>
              </form>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {coupons.map((cpn) => (
                  <div
                    key={cpn.id}
                    className="flex flex-col justify-between rounded-lg border border-neutral-200 bg-white p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-base font-semibold text-neutral-950">
                          {cpn.code}
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            cpn.active ? 'text-[#16423C]' : 'text-neutral-400'
                          }`}
                        >
                          {cpn.active ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-neutral-600">{cpn.description}</p>
                      <p className="mt-2 text-xs text-neutral-400 tabular-nums">
                        Min order: {formatBDT(cpn.minSubtotal)}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-neutral-100 pt-3">
                      <button
                        type="button"
                        onClick={() => onToggleCoupon(cpn.id)}
                        className="text-xs font-medium text-[#16423C] hover:underline"
                      >
                        {cpn.active ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCoupon(cpn.id)}
                        className="text-xs font-medium text-red-600 hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SETTINGS */}
          {tab === 'settings' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSaveSettings(draftSettings);
                setSettingsSaved(true);
                setTimeout(() => setSettingsSaved(false), 2500);
              }}
              className="max-w-3xl space-y-6"
            >
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-neutral-500">Storefront Configuration</p>
                  <h1 className="mt-1 font-display text-3xl font-medium text-neutral-950">
                    Store Settings
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={onResetDemoData}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Demo Data
                </button>
              </div>

              <div className="rounded-lg border border-neutral-200 bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EEF4F2] text-[#16423C]">
                      <Database className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="font-sans text-sm font-semibold text-neutral-950">
                        Supabase Database &amp; Image Storage
                      </h2>
                      <p className="mt-0.5 text-xs text-neutral-600">
                        {supabaseStatus === 'connected'
                          ? supabaseAdminEmail
                            ? `Connected and signed in as ${supabaseAdminEmail}. Product uploads save to the product-images bucket.`
                            : 'Supabase tables are live. Sign in with your admin email to edit products and upload photos.'
                          : supabaseStatus === 'needs_schema'
                          ? 'Supabase project is linked, waiting for supabase/schema.sql to be run once in your Supabase SQL Editor.'
                          : 'Running in local browser storage mode.'}
                      </p>
                    </div>
                  </div>
                  {supabaseAdminEmail && (
                    <button
                      type="button"
                      onClick={() => {
                        onSupabaseSignOut();
                        setUnlocked(false);
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-6">
                <div>
                  <h2 className="font-sans text-sm font-semibold text-neutral-950">
                    Storefront Category Visibility
                  </h2>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    Turn off any category to immediately hide it and its products from customers across the navigation, catalog, hero slider, and footer.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {CATEGORIES.map((category) => {
                    const isHidden = hiddenCategories.includes(category);
                    return (
                      <div
                        key={category}
                        className="flex items-center justify-between rounded-md border border-neutral-200 px-3.5 py-2.5"
                      >
                        <span
                          className={`text-sm font-medium ${
                            isHidden ? 'text-neutral-400 line-through' : 'text-neutral-900'
                          }`}
                        >
                          {category}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={!isHidden}
                          aria-label={`${isHidden ? 'Show' : 'Hide'} ${category}`}
                          onClick={() => toggleCategoryVisibility(category)}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            isHidden ? 'bg-neutral-300' : 'bg-[#16423C]'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                              isHidden ? 'translate-x-1' : 'translate-x-4.5'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-5 rounded-lg border border-neutral-200 bg-white p-6">
                <h2 className="font-sans text-sm font-semibold text-neutral-950">
                  Brand &amp; Announcement Bar
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">Store Name</label>
                    <input
                      type="text"
                      value={draftSettings.storeName}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, storeName: e.target.value })
                      }
                      className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">Admin PIN</label>
                    <input
                      type="text"
                      value={draftSettings.adminPin}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, adminPin: e.target.value })
                      }
                      className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm tabular-nums"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-neutral-700">
                    <input
                      type="checkbox"
                      checked={draftSettings.announcementEnabled}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          announcementEnabled: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#16423C]"
                    />
                    Show top announcement bar
                  </label>
                  <input
                    type="text"
                    value={draftSettings.announcementText}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, announcementText: e.target.value })
                    }
                    className="h-10 w-full rounded-md border border-neutral-300 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-5 rounded-lg border border-neutral-200 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-sans text-sm font-semibold text-neutral-950">
                      Hero Trending Slides ({draftSettings.heroSlides.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-neutral-500">
                      Full-width sliding banners showcased at the top of your storefront. Add manually or import in bulk via CSV.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-700">
                      Interval (sec)
                      <input
                        type="number"
                        min={3}
                        max={60}
                        value={draftSettings.heroSlideIntervalSec}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            heroSlideIntervalSec: Math.max(3, Number(e.target.value) || 10),
                          })
                        }
                        className="h-8 w-16 rounded border border-neutral-300 px-2 text-xs tabular-nums"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={downloadHeroSlidesCSVTemplate}
                      className="inline-flex h-8 items-center gap-1 rounded border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      CSV Template
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHeroCsvFileName('');
                        setHeroCsvRawText('');
                        setHeroCsvMode('append');
                        setHeroCsvReplaceConfirmed(false);
                        setHeroCsvModalOpen(true);
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded border border-[#16423C]/40 bg-[#EEF4F2] px-2.5 text-xs font-medium text-[#16423C] hover:bg-[#DDEAE6]"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      Bulk CSV Upload
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const newSlide: HeroSlide = {
                          id: `slide-${Date.now()}`,
                          image: '',
                          eyebrow: 'Trending',
                          title: 'New Featured Product',
                          subtitle: 'Available with Cash on Delivery across Bangladesh.',
                          ctaLabel: 'Shop Now',
                          category: 'Bags',
                          displayOrder: draftSettings.heroSlides.length + 1,
                          active: true,
                        };
                        setDraftSettings({
                          ...draftSettings,
                          heroSlides: [...draftSettings.heroSlides, newSlide],
                        });
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Slide
                    </button>
                  </div>
                </div>

                {heroCsvReport && (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-[#16423C]/20 bg-[#EEF4F2] px-3.5 py-2.5 text-xs text-[#16423C]">
                    <span>{heroCsvReport}</span>
                    <button
                      type="button"
                      onClick={() => setHeroCsvReport(null)}
                      className="p-0.5 hover:opacity-70"
                      aria-label="Dismiss import report"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="space-y-4">
                  {draftSettings.heroSlides.map((slide, idx) => (
                    <div
                      key={slide.id}
                      className={`flex flex-col gap-3 rounded-lg border p-3.5 sm:flex-row ${
                        slide.active === false
                          ? 'border-neutral-200 bg-neutral-100/70 opacity-75'
                          : 'border-neutral-200 bg-[#FAFAFA]'
                      }`}
                    >
                      <div className="h-24 w-full shrink-0 overflow-hidden rounded border border-neutral-200 bg-white sm:w-32">
                        {slide.image ? (
                          <img
                            src={slide.image}
                            alt={slide.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[11px] text-neutral-400">
                            No image
                          </div>
                        )}
                      </div>

                      <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={slide.title}
                          onChange={(e) => {
                            const next = [...draftSettings.heroSlides];
                            next[idx] = { ...slide, title: e.target.value };
                            setDraftSettings({ ...draftSettings, heroSlides: next });
                          }}
                          placeholder="Slide Title"
                          className="h-9 rounded border border-neutral-300 bg-white px-2.5 text-xs font-medium"
                        />
                        <input
                          type="text"
                          value={slide.eyebrow}
                          onChange={(e) => {
                            const next = [...draftSettings.heroSlides];
                            next[idx] = { ...slide, eyebrow: e.target.value };
                            setDraftSettings({ ...draftSettings, heroSlides: next });
                          }}
                          placeholder="Eyebrow (e.g. Trending · Bags)"
                          className="h-9 rounded border border-neutral-300 bg-white px-2.5 text-xs"
                        />
                        <input
                          type="text"
                          value={slide.subtitle}
                          onChange={(e) => {
                            const next = [...draftSettings.heroSlides];
                            next[idx] = { ...slide, subtitle: e.target.value };
                            setDraftSettings({ ...draftSettings, heroSlides: next });
                          }}
                          placeholder="Short description / price"
                          className="h-9 rounded border border-neutral-300 bg-white px-2.5 text-xs sm:col-span-2"
                        />
                        <input
                          type="text"
                          value={slide.image}
                          onChange={(e) => {
                            const next = [...draftSettings.heroSlides];
                            next[idx] = { ...slide, image: e.target.value };
                            setDraftSettings({ ...draftSettings, heroSlides: next });
                          }}
                          placeholder="Image URL..."
                          className="h-9 rounded border border-neutral-300 bg-white px-2.5 text-xs"
                        />
                        <div className="flex items-center gap-2">
                          <select
                            value={slide.productId ?? ''}
                            onChange={(e) => {
                              const next = [...draftSettings.heroSlides];
                              const prod = products.find((p) => p.id === e.target.value);
                              next[idx] = {
                                ...slide,
                                productId: e.target.value || undefined,
                                sku: prod?.sku ?? slide.sku,
                                category: prod?.category ?? slide.category,
                              };
                              setDraftSettings({ ...draftSettings, heroSlides: next });
                            }}
                            className="h-9 min-w-0 flex-1 rounded border border-neutral-300 bg-white px-2 text-xs"
                          >
                            <option value="">Link to category...</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.title}
                              </option>
                            ))}
                          </select>
                          <label className="inline-flex h-9 cursor-pointer items-center gap-1 rounded border border-neutral-300 bg-white px-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 shrink-0">
                            <Upload className="h-3.5 w-3.5" />
                            {uploadingSlot === `hero-${idx}` && <span>...</span>}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/gif"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                if (supabaseStatus === 'connected' && supabaseAdminEmail) {
                                  setUploadingSlot(`hero-${idx}`);
                                  const res = await onUploadImage(file, 'hero');
                                  setUploadingSlot(null);
                                  if (res.url) {
                                    const next = [...draftSettings.heroSlides];
                                    next[idx] = { ...slide, image: res.url };
                                    setDraftSettings({ ...draftSettings, heroSlides: next });
                                  }
                                  return;
                                }
                                const reader = new FileReader();
                                reader.onload = () => {
                                  if (typeof reader.result !== 'string') return;
                                  const next = [...draftSettings.heroSlides];
                                  next[idx] = { ...slide, image: reader.result };
                                  setDraftSettings({ ...draftSettings, heroSlides: next });
                                };
                                reader.readAsDataURL(file);
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            disabled={draftSettings.heroSlides.length <= 1}
                            onClick={() =>
                              setDraftSettings({
                                ...draftSettings,
                                heroSlides: draftSettings.heroSlides.filter((s) => s.id !== slide.id),
                              })
                            }
                            aria-label={`Remove slide ${idx + 1}`}
                            className="p-1.5 text-neutral-400 hover:text-red-600 disabled:opacity-30"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={slide.destinationUrl ?? ''}
                          onChange={(e) => {
                            const next = [...draftSettings.heroSlides];
                            next[idx] = {
                              ...slide,
                              destinationUrl: e.target.value || undefined,
                            };
                            setDraftSettings({ ...draftSettings, heroSlides: next });
                          }}
                          placeholder="Destination URL (optional, e.g. /product/...)"
                          className="h-8 rounded border border-neutral-300 bg-white px-2.5 text-[11px]"
                        />
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <input
                            type="text"
                            value={slide.sku ?? ''}
                            onChange={(e) => {
                              const next = [...draftSettings.heroSlides];
                              next[idx] = { ...slide, sku: e.target.value || undefined };
                              setDraftSettings({ ...draftSettings, heroSlides: next });
                            }}
                            placeholder="SKU"
                            className="h-8 w-24 rounded border border-neutral-300 bg-white px-2 font-mono text-[11px]"
                          />
                          <label className="inline-flex items-center gap-1 text-neutral-600">
                            Order
                            <input
                              type="number"
                              min={0}
                              value={slide.displayOrder ?? idx + 1}
                              onChange={(e) => {
                                const next = [...draftSettings.heroSlides];
                                next[idx] = {
                                  ...slide,
                                  displayOrder: Math.max(0, Number(e.target.value) || 0),
                                };
                                setDraftSettings({ ...draftSettings, heroSlides: next });
                              }}
                              className="h-8 w-14 rounded border border-neutral-300 bg-white px-1.5 tabular-nums text-[11px]"
                            />
                          </label>
                          <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 font-medium text-neutral-700">
                            <input
                              type="checkbox"
                              checked={slide.active !== false}
                              onChange={(e) => {
                                const next = [...draftSettings.heroSlides];
                                next[idx] = { ...slide, active: e.target.checked };
                                setDraftSettings({ ...draftSettings, heroSlides: next });
                              }}
                              className="h-3.5 w-3.5 accent-[#16423C]"
                            />
                            Active
                          </label>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-6">
                <h2 className="font-sans text-sm font-semibold text-neutral-950">
                  Bangladesh Delivery &amp; WhatsApp
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Inside Dhaka Fee (৳)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={draftSettings.dhakaDeliveryFee}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          dhakaDeliveryFee: Number(e.target.value) || 0,
                        })
                      }
                      className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Outside Dhaka Fee (৳)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={draftSettings.outsideDhakaDeliveryFee}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          outsideDhakaDeliveryFee: Number(e.target.value) || 0,
                        })
                      }
                      className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Free Delivery Over (৳)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={draftSettings.freeDeliveryThreshold}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          freeDeliveryThreshold: Number(e.target.value) || 0,
                        })
                      }
                      className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      WhatsApp Order Number (with 880)
                    </label>
                    <input
                      type="text"
                      value={draftSettings.whatsappNumber}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, whatsappNumber: e.target.value })
                      }
                      className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Support Phone
                    </label>
                    <input
                      type="text"
                      value={draftSettings.supportPhone}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, supportPhone: e.target.value })
                      }
                      className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">bKash Number</label>
                    <input
                      type="text"
                      value={draftSettings.bkashNumber}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, bkashNumber: e.target.value })
                      }
                      className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">Nagad Number</label>
                    <input
                      type="text"
                      value={draftSettings.nagadNumber}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, nagadNumber: e.target.value })
                      }
                      className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 font-mono text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Order Alert Email
                    </label>
                    <input
                      type="email"
                      value={draftSettings.supportEmail}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, supportEmail: e.target.value })
                      }
                      placeholder="owner@erisbd.store"
                      className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Showroom Address
                    </label>
                    <input
                      type="text"
                      value={draftSettings.showroomAddress}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, showroomAddress: e.target.value })
                      }
                      className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-6">
                <h2 className="font-sans text-sm font-semibold text-neutral-950">
                  Automatic Order Alerts
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
                  <div className="space-y-3 rounded-md border border-neutral-200 bg-[#FAFAFA] p-4">
                    <div className="flex items-start gap-2.5">
                      <Mail className="mt-0.5 h-4 w-4 shrink-0 text-neutral-700" />
                      <div>
                        <p className="font-medium text-neutral-900">Gmail Alerts</p>
                        <p className="mt-0.5 text-neutral-600">
                          {gmailConnected
                            ? `Connected: ${gmailUserEmail ?? draftSettings.supportEmail}`
                            : notifyStatus?.emailConfigured
                            ? `Server ready (${notifyStatus.emailProvider?.toUpperCase()})`
                            : 'Connect Gmail to send test & order emails'}
                        </p>
                      </div>
                    </div>

                    {gmailError && (
                      <p className="rounded border border-red-200 bg-red-50 px-2.5 py-2 text-red-700">
                        {gmailError}
                      </p>
                    )}

                    {gmailConnected ? (
                      confirmTestEmail ? (
                        <div className="rounded border border-neutral-200 bg-white p-3 text-neutral-700">
                          <p>
                            Send a test alert email to{' '}
                            <strong>{draftSettings.supportEmail}</strong>?
                          </p>
                          <div className="mt-2.5 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmTestEmail(false)}
                              className="h-8 rounded border border-neutral-300 px-3 font-medium text-neutral-700 hover:bg-neutral-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={sendingTestEmail}
                              onClick={async () => {
                                setSendingTestEmail(true);
                                await onSendTestGmail(draftSettings.supportEmail);
                                setSendingTestEmail(false);
                                setConfirmTestEmail(false);
                              }}
                              className="h-8 rounded bg-[#16423C] px-3 font-medium text-white hover:bg-[#0F2F2B] disabled:opacity-60"
                            >
                              {sendingTestEmail ? 'Sending…' : 'Confirm & Send'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmTestEmail(true)}
                            className="h-8 rounded border border-neutral-300 bg-white px-3 font-medium text-neutral-800 hover:bg-neutral-50"
                          >
                            Send Test Alert
                          </button>
                          <button
                            type="button"
                            onClick={onDisconnectGmail}
                            className="h-8 rounded px-2.5 font-medium text-neutral-500 hover:text-neutral-900"
                          >
                            Disconnect
                          </button>
                        </div>
                      )
                    ) : (
                      <div className="pt-0.5">
                        <GoogleSignInButton
                          onClick={onConnectGmail}
                          disabled={gmailConnecting}
                          label={gmailConnecting ? 'Connecting…' : 'Sign in with Google'}
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 rounded-md border border-neutral-200 bg-[#FAFAFA] p-4">
                    <div className="flex items-start gap-2.5">
                      <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-neutral-700" />
                      <div>
                        <p className="font-medium text-neutral-900">WhatsApp Alerts</p>
                        <p className="mt-0.5 font-mono text-neutral-800">
                          +{draftSettings.whatsappNumber.replace(/[^\d]/g, '')}
                        </p>
                        <p className="mt-1 text-neutral-600">
                          {notifyStatus?.whatsappConfigured
                            ? `Auto-push active (${
                                notifyStatus.whatsappProvider === 'whatsapp-cloud'
                                  ? 'WhatsApp Cloud'
                                  : 'CallMeBot'
                              })`
                            : 'Order links use this number. Set WHATSAPP_CLOUD_TOKEN or CALLMEBOT_API_KEY in server secrets for background alerts.'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Meta Product Catalog Feed URL */}
              <div className="rounded-lg border border-neutral-200 bg-white p-5 space-y-2.5">
                <div>
                  <h2 className="font-sans text-sm font-semibold text-neutral-950">
                    Meta Product Catalog Feed
                  </h2>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    Paste this live read-only feed URL into Meta Commerce Manager → Data Sources → Data Feed for automatic retargeting ads and Facebook/Instagram Shop tagging. Hidden categories are automatically excluded.
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    readOnly
                    value={
                      typeof window !== 'undefined'
                        ? `${window.location.origin}/api/meta-catalog`
                        : 'https://erisbd.store/api/meta-catalog'
                    }
                    aria-label="Meta product catalog feed URL"
                    className="h-9 flex-1 rounded-md border border-neutral-300 bg-[#FAFAFA] px-3 font-mono text-xs text-neutral-800"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const feedUrl =
                        typeof window !== 'undefined'
                          ? `${window.location.origin}/api/meta-catalog`
                          : 'https://erisbd.store/api/meta-catalog';
                      try {
                        await navigator.clipboard.writeText(feedUrl);
                        setCopiedCatalogUrl(true);
                        setTimeout(() => setCopiedCatalogUrl(false), 2000);
                      } catch {
                        // Ignore clipboard failures
                      }
                    }}
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                  >
                    {copiedCatalogUrl ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#15803D]" />
                        Copied Feed URL
                      </>
                    ) : (
                      <>
                        <Link2 className="h-3.5 w-3.5" />
                        Copy Feed URL
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <button
                  type="submit"
                  className="h-11 rounded-md bg-[#16423C] px-6 text-sm font-semibold text-white hover:bg-[#0F2F2B]"
                >
                  Save Settings
                </button>
                {settingsSaved && (
                  <span className="text-sm font-medium text-[#16423C]">
                    Settings updated live!
                  </span>
                )}
              </div>
            </form>
          )}

          {/* ABOUT US CMS */}
          {tab === 'about' && (
            <AboutUsAdmin
              content={aboutContent}
              settings={settings}
              supabaseStatus={supabaseStatus}
              supabaseAdminEmail={supabaseAdminEmail}
              onSave={onSaveAboutContent}
              onUploadImage={onUploadImage}
            />
          )}

          {/* SEO OVERVIEW & METADATA */}
          {tab === 'seo' && (
            <SeoOverviewAdmin
              products={products}
              settings={settings}
              aboutContent={aboutContent}
              onSaveSettings={onSaveSettings}
              onEditProduct={(prod) => {
                setIsNewProduct(false);
                setEditingProduct({ ...prod });
              }}
            />
          )}
        </main>
      </div>

      {/* Product Editor Modal (supports 5 Image Slots!) */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleProductSubmit}
            className="relative my-8 w-full max-w-3xl rounded-xl bg-white p-6 shadow-2xl sm:p-8 space-y-6"
          >
            <button
              type="button"
              onClick={() => setEditingProduct(null)}
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100"
            >
              <X className="h-5 w-5" />
            </button>

            <div>
              <p className="text-xs font-medium text-[#16423C]">
                {isNewProduct ? 'Create Product' : 'Edit Product'}
              </p>
              <h2 className="mt-1 font-display text-2xl font-medium text-neutral-950">
                {editingProduct.title || 'New Catalog Item'}
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-700">Title *</label>
                <input
                  required
                  type="text"
                  value={editingProduct.title}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, title: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-700">Short Subtitle</label>
                <input
                  type="text"
                  value={editingProduct.subtitle}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, subtitle: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700">Category</label>
                <select
                  value={editingProduct.category}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      category: e.target.value as ProductCategory,
                    })
                  }
                  className="mt-1 h-10 w-full rounded-md border border-neutral-300 bg-white px-3 text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700">SKU</label>
                <input
                  type="text"
                  value={editingProduct.sku}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, sku: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700">Price (৳)</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={editingProduct.price}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, price: Number(e.target.value) || 0 })
                  }
                  className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700">
                  Compare-at Price (৳, optional)
                </label>
                <input
                  type="number"
                  min={0}
                  value={editingProduct.compareAtPrice ?? ''}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      compareAtPrice: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-700">Description</label>
                <textarea
                  rows={3}
                  value={editingProduct.description}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, description: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-neutral-300 p-3 text-sm"
                />
              </div>

              {/* Pre-Order & Inventory Rules */}
              <div className="sm:col-span-2 rounded-lg border border-neutral-200 bg-[#FAFAFA] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-neutral-900">
                      Product Type &amp; Pre-Order Mode
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      Pre-order items automatically join the &ldquo;Pre-Order Products&rdquo; category and require {formatBDT(PREORDER_ADVANCE_PER_UNIT)} advance per unit.
                    </p>
                  </div>
                  <div className="inline-flex rounded-md border border-neutral-300 bg-white p-0.5 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingProduct({
                          ...editingProduct,
                          isPreOrder: false,
                          category:
                            editingProduct.category === 'Pre-Order Products'
                              ? 'Lifestyle Product'
                              : editingProduct.category,
                        })
                      }
                      className={`rounded px-3 py-1.5 transition-colors ${
                        !editingProduct.isPreOrder &&
                        editingProduct.category !== 'Pre-Order Products'
                          ? 'bg-[#16423C] text-white'
                          : 'text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      Regular Product
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingProduct({
                          ...editingProduct,
                          isPreOrder: true,
                          category: 'Pre-Order Products',
                        })
                      }
                      className={`rounded px-3 py-1.5 transition-colors ${
                        editingProduct.isPreOrder ||
                        editingProduct.category === 'Pre-Order Products'
                          ? 'bg-[#16423C] text-white'
                          : 'text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      Pre-Order Product
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Total Stock Qty
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={editingProduct.variants.length > 0}
                      value={
                        editingProduct.variants.length > 0
                          ? editingProduct.variants.reduce((s, v) => s + Math.max(0, v.stock), 0)
                          : editingProduct.stock
                      }
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          stock: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="mt-1 h-9 w-full rounded border border-neutral-300 bg-white px-2.5 text-sm tabular-nums disabled:bg-neutral-100"
                    />
                    {editingProduct.variants.length > 0 && (
                      <p className="mt-0.5 text-[10px] text-neutral-500">
                        Auto-summed from options below
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Low-Stock Threshold
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editingProduct.lowStockThreshold ?? 5}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          lowStockThreshold: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="mt-1 h-9 w-full rounded border border-neutral-300 bg-white px-2.5 text-sm tabular-nums"
                    />
                  </div>
                  <div className="flex items-center pt-4">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-neutral-700">
                      <input
                        type="checkbox"
                        checked={Boolean(editingProduct.allowBackorders)}
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            allowBackorders: e.target.checked,
                          })
                        }
                        className="h-4 w-4 accent-[#16423C]"
                      />
                      Allow backorders when 0
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* 5-Image Gallery Slots Editor */}
            <div className="border-t border-neutral-200 pt-5">
              <h3 className="font-sans text-sm font-semibold text-neutral-950">
                Product Gallery (5 Image Slots)
              </h3>
              <p className="mt-0.5 text-xs text-neutral-500">
                {supabaseStatus === 'connected' && supabaseAdminEmail
                  ? 'Upload photos directly to Supabase Storage (product-images bucket) or paste image URLs.'
                  : 'Paste image URLs or upload local photos for each slot shown on the product page.'}
              </p>
              {uploadError && (
                <p className="mt-2 rounded bg-red-50 px-3 py-2 text-xs text-red-700">
                  {uploadError}
                </p>
              )}

              <div className="mt-4 space-y-3">
                {editingProduct.images.map((img, idx) => (
                  <div
                    key={img.id}
                    className="flex flex-col gap-3 rounded-lg border border-neutral-200 bg-[#FAFAFA] p-3 sm:flex-row sm:items-center"
                  >
                    <div className="h-16 w-20 shrink-0 overflow-hidden rounded border border-neutral-200 bg-white">
                      <ProductMedia image={img} product={editingProduct} compact />
                    </div>
                    <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={img.label}
                        onChange={(e) => {
                          const next = [...editingProduct.images];
                          next[idx] = { ...img, label: e.target.value };
                          setEditingProduct({ ...editingProduct, images: next });
                        }}
                        placeholder={`Label (e.g. Angle ${idx + 1})`}
                        className="h-9 rounded border border-neutral-300 bg-white px-2.5 text-xs"
                      />
                      <input
                        type="text"
                        value={img.isSpecCard ? 'Spec & Care Card' : img.url}
                        disabled={Boolean(img.isSpecCard)}
                        onChange={(e) => {
                          const next = [...editingProduct.images];
                          next[idx] = { ...img, url: e.target.value, isSpecCard: false };
                          setEditingProduct({ ...editingProduct, images: next });
                        }}
                        placeholder="Image URL..."
                        className="h-9 rounded border border-neutral-300 bg-white px-2.5 text-xs disabled:bg-neutral-100"
                      />
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="inline-flex h-9 cursor-pointer items-center gap-1 rounded border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100">
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingSlot === `prod-${idx}` ? 'Uploading...' : 'Upload'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          disabled={uploadingSlot === `prod-${idx}`}
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleImageUpload(idx, file);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Color Options Editor */}
            <div className="border-t border-neutral-200 pt-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-sans text-sm font-semibold text-neutral-950">
                    Color Options (optional)
                  </h3>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    Add colors shoppers can pick on the product page. Leave empty if this item comes in one color.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextColor: ProductColorOption = {
                      id: `c-${Date.now()}`,
                      name: '',
                      hex: '#16423C',
                    };
                    setEditingProduct({
                      ...editingProduct,
                      colors: [...(editingProduct.colors ?? []), nextColor],
                    });
                  }}
                  className="shrink-0 text-xs font-medium text-[#16423C] hover:underline"
                >
                  + Add Color
                </button>
              </div>

              {/* Quick preset swatches */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {PRESET_COLORS.map((preset) => {
                  const existingColors = editingProduct.colors ?? [];
                  const active = existingColors.some(
                    (c) => c.name.trim().toLowerCase() === preset.name.toLowerCase()
                  );
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => {
                        if (active) {
                          setEditingProduct({
                            ...editingProduct,
                            colors: existingColors.filter(
                              (c) => c.name.trim().toLowerCase() !== preset.name.toLowerCase()
                            ),
                          });
                        } else {
                          setEditingProduct({
                            ...editingProduct,
                            colors: [
                              ...existingColors,
                              {
                                id: `c-${Date.now()}-${preset.name.toLowerCase().replace(/\s+/g, '-')}`,
                                name: preset.name,
                                hex: preset.hex,
                              },
                            ],
                          });
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#16423C] bg-[#EEF4F2] text-[#16423C]'
                          : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-neutral-300"
                        style={{ backgroundColor: preset.hex }}
                      />
                      {preset.name}
                    </button>
                  );
                })}
              </div>

              {(editingProduct.colors ?? []).length > 0 && (
                <div className="mt-3 space-y-2">
                  {(editingProduct.colors ?? []).map((color, idx) => (
                    <div key={color.id} className="flex items-center gap-2">
                      <input
                        type="color"
                        value={color.hex || '#171717'}
                        onChange={(e) => {
                          const next = [...(editingProduct.colors ?? [])];
                          next[idx] = { ...color, hex: e.target.value };
                          setEditingProduct({ ...editingProduct, colors: next });
                        }}
                        aria-label={`Pick color swatch ${idx + 1}`}
                        className="h-9 w-11 shrink-0 cursor-pointer rounded border border-neutral-300 bg-white p-0.5"
                      />
                      <input
                        type="text"
                        value={color.name}
                        onChange={(e) => {
                          const next = [...(editingProduct.colors ?? [])];
                          next[idx] = { ...color, name: e.target.value };
                          setEditingProduct({ ...editingProduct, colors: next });
                        }}
                        placeholder="Color name (e.g., Matte Black, Sage Green)"
                        className="h-9 flex-1 rounded border border-neutral-300 bg-white px-2.5 text-xs text-neutral-900"
                      />
                      <span className="hidden w-16 font-mono text-[11px] text-neutral-500 sm:inline">
                        {color.hex.toUpperCase()}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingProduct({
                            ...editingProduct,
                            colors: (editingProduct.colors ?? []).filter((c) => c.id !== color.id),
                          })
                        }
                        aria-label={`Remove color ${color.name || idx + 1}`}
                        className="p-2 text-neutral-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Variants Editor */}
            <div className="border-t border-neutral-200 pt-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-sans text-sm font-semibold text-neutral-950">
                    Variety / Size / Option
                  </h3>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    Add sizes, packs, styles, or single-color variants with stock counts. Optional swatch dot per row.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextVar: ProductVariant = {
                      id: `v-${Date.now()}`,
                      label: 'New Option',
                      skuSuffix: `V${editingProduct.variants.length + 1}`,
                      stock: 5,
                    };
                    setEditingProduct({
                      ...editingProduct,
                      variants: [...editingProduct.variants, nextVar],
                    });
                  }}
                  className="shrink-0 text-xs font-medium text-[#16423C] hover:underline"
                >
                  + Add Option
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {editingProduct.variants.map((variant, idx) => (
                  <div key={variant.id} className="flex items-center gap-2">
                    <div className="relative flex items-center shrink-0">
                      <input
                        type="color"
                        value={variant.colorHex || '#16423C'}
                        onChange={(e) => {
                          const next = [...editingProduct.variants];
                          next[idx] = { ...variant, colorHex: e.target.value };
                          setEditingProduct({ ...editingProduct, variants: next });
                        }}
                        title="Optional color swatch for this option"
                        aria-label={`Color swatch for option ${variant.label || idx + 1}`}
                        className={`h-9 w-9 cursor-pointer rounded border bg-white p-0.5 ${
                          variant.colorHex ? 'border-[#16423C]' : 'border-neutral-300 opacity-50'
                        }`}
                      />
                      {variant.colorHex && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...editingProduct.variants];
                            next[idx] = { ...variant, colorHex: undefined };
                            setEditingProduct({ ...editingProduct, variants: next });
                          }}
                          title="Clear option swatch"
                          aria-label="Clear option swatch"
                          className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-neutral-700 text-white hover:bg-red-600"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={variant.label}
                      onChange={(e) => {
                        const next = [...editingProduct.variants];
                        next[idx] = { ...variant, label: e.target.value };
                        setEditingProduct({ ...editingProduct, variants: next });
                      }}
                      placeholder="Option / Size / Variety (e.g., M, L, Pack of 2)"
                      className="h-9 flex-1 rounded border border-neutral-300 bg-white px-2.5 text-xs text-neutral-900"
                    />
                    <input
                      type="number"
                      min={0}
                      value={variant.stock}
                      onChange={(e) => {
                        const next = [...editingProduct.variants];
                        next[idx] = { ...variant, stock: Number(e.target.value) || 0 };
                        setEditingProduct({ ...editingProduct, variants: next });
                      }}
                      className="h-9 w-20 rounded border border-neutral-300 bg-white px-2.5 text-xs text-neutral-900 tabular-nums sm:w-24"
                      aria-label="Stock"
                      placeholder="Stock"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditingProduct({
                          ...editingProduct,
                          variants: editingProduct.variants.filter((v) => v.id !== variant.id),
                        })
                      }
                      aria-label={`Remove option ${variant.label || idx + 1}`}
                      className="p-2 text-neutral-400 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Search Engine Optimization (SEO) */}
            <div className="rounded-lg border border-neutral-200 bg-[#FAFAFA] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-sans text-sm font-semibold text-neutral-950">
                    Search Engine Optimization (SEO)
                  </h3>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    Optional custom metadata for Google search snippets, social sharing, and sitemaps.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-neutral-800">
                  <input
                    type="checkbox"
                    checked={editingProduct.isIndexable !== false}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        isIndexable: e.target.checked,
                      })
                    }
                    className="rounded border-neutral-300 text-[#16423C]"
                  />
                  Index in Google
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-neutral-700">
                      SEO Title ({(editingProduct.seoTitle ?? '').length}/65)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingProduct({
                          ...editingProduct,
                          seoTitle: generateDefaultProductSeoTitle(
                            editingProduct,
                            settings.storeName
                          ),
                        })
                      }
                      className="text-[11px] font-medium text-[#16423C] hover:underline"
                    >
                      Auto-generate
                    </button>
                  </div>
                  <input
                    type="text"
                    maxLength={100}
                    value={editingProduct.seoTitle ?? ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, seoTitle: e.target.value })
                    }
                    placeholder={generateDefaultProductSeoTitle(editingProduct, settings.storeName)}
                    className="mt-1 h-9 w-full rounded border border-neutral-300 bg-white px-2.5 text-xs text-neutral-900"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-neutral-700">
                      Meta Description ({(editingProduct.seoDescription ?? '').length}/165)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingProduct({
                          ...editingProduct,
                          seoDescription: generateDefaultProductSeoDescription(
                            editingProduct,
                            settings.storeName
                          ),
                        })
                      }
                      className="text-[11px] font-medium text-[#16423C] hover:underline"
                    >
                      Auto-generate
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    maxLength={240}
                    value={editingProduct.seoDescription ?? ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, seoDescription: e.target.value })
                    }
                    placeholder={generateDefaultProductSeoDescription(
                      editingProduct,
                      settings.storeName
                    )}
                    className="mt-1 w-full rounded border border-neutral-300 bg-white p-2 text-xs text-neutral-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-700">
                    Custom URL Slug (optional)
                  </label>
                  <input
                    type="text"
                    value={editingProduct.seoSlug ?? ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, seoSlug: e.target.value })
                    }
                    placeholder={slugifySeo(editingProduct.title || 'product-name')}
                    className="mt-1 h-9 w-full rounded border border-neutral-300 bg-white px-2.5 font-mono text-xs text-neutral-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-700">
                    Primary Image ALT Text
                  </label>
                  <input
                    type="text"
                    value={editingProduct.imageAlt ?? ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, imageAlt: e.target.value })
                    }
                    placeholder={generateDefaultImageAlt(editingProduct)}
                    className="mt-1 h-9 w-full rounded border border-neutral-300 bg-white px-2.5 text-xs text-neutral-900"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-neutral-700">
                    Canonical URL Override (optional, leave blank for default)
                  </label>
                  <input
                    type="text"
                    value={editingProduct.canonicalUrl ?? ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, canonicalUrl: e.target.value })
                    }
                    placeholder="https://erisbd.store/product/..."
                    className="mt-1 h-9 w-full rounded border border-neutral-300 bg-white px-2.5 font-mono text-xs text-neutral-900"
                  />
                </div>
              </div>

              {(() => {
                const issues = auditProductSeo(editingProduct, products, hiddenCategories);
                if (issues.length === 0) return null;
                return (
                  <div className="rounded border border-amber-200 bg-amber-50/70 p-3 space-y-1">
                    <p className="text-[11px] font-semibold text-amber-900">SEO Audit Notes</p>
                    {issues.map((issue) => (
                      <p
                        key={issue.code}
                        className={`text-[11px] ${
                          issue.severity === 'error' ? 'font-medium text-red-700' : 'text-amber-800'
                        }`}
                      >
                        • {issue.message}
                      </p>
                    ))}
                  </div>
                );
              })()}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-neutral-200 pt-5">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="h-10 rounded-md border border-neutral-300 px-4 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 rounded-md bg-[#16423C] px-6 text-sm font-semibold text-white hover:bg-[#0F2F2B]"
              >
                Save Product
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Order Detail Drawer / Modal */}
      {inspectingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]">
          <div id="printable-invoice" className="relative w-full max-w-xl rounded-xl bg-white p-6 shadow-2xl sm:p-8">
            <button
              type="button"
              onClick={() => setInspectingOrder(null)}
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100"
            >
              <X className="h-5 w-5" />
            </button>

            <p className="font-mono text-xs text-neutral-500">Order {inspectingOrder.id}</p>
            <h2 className="mt-1 font-display text-2xl font-medium text-neutral-950">
              {inspectingOrder.customerName}
            </h2>
            <p className="text-sm text-neutral-600 tabular-nums">{inspectingOrder.phone}</p>

            <div className="mt-5 grid grid-cols-2 gap-4 rounded-lg border border-neutral-200 bg-[#FAFAFA] p-4 text-xs">
              <div>
                <p className="text-neutral-500">Shipping Address</p>
                <p className="mt-1 font-medium text-neutral-900">{inspectingOrder.address}</p>
                <p className="text-neutral-600">
                  {inspectingOrder.district}, {inspectingOrder.division} ({inspectingOrder.deliveryZone})
                </p>
              </div>
              <div>
                <p className="text-neutral-500">Payment &amp; Status</p>
                <p className="mt-1 font-medium text-neutral-900">
                  {inspectingOrder.paymentMethod}
                </p>
                {inspectingOrder.trxId && (
                  <p className="font-mono text-neutral-700">TrxID: {inspectingOrder.trxId}</p>
                )}
                <p className="mt-1 font-medium text-[#16423C]">{inspectingOrder.status}</p>
              </div>
            </div>

            {inspectingOrder.note && (
              <p className="mt-3 text-xs text-neutral-600">
                <strong>Customer note:</strong> {inspectingOrder.note}
              </p>
            )}

            {(() => {
              const liveOrder = orders.find((o) => o.id === inspectingOrder.id) ?? inspectingOrder;
              const showPaymentReview =
                liveOrder.isPreOrder ||
                liveOrder.paymentMethod === 'bKash' ||
                Boolean(liveOrder.trxId) ||
                (liveOrder.paymentVerificationStatus &&
                  liveOrder.paymentVerificationStatus !== 'not_required');
              return (
                <>
                  {showPaymentReview && (
                    <div className="mt-4 rounded-lg border border-[#16423C]/20 bg-[#EEF4F2]/40 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-neutral-900">
                          bKash Payment Verification
                        </p>
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${verificationBadgeStyle(
                            liveOrder.paymentVerificationStatus
                          )}`}
                        >
                          {getPaymentVerificationLabel(liveOrder.paymentVerificationStatus)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <p className="text-neutral-500">Customer TrxID</p>
                          <p className="font-mono font-semibold text-neutral-950">
                            {liveOrder.trxId || 'Not submitted yet'}
                          </p>
                        </div>
                        <div>
                          <p className="text-neutral-500">
                            {liveOrder.isPreOrder ? 'Advance Required' : 'Order Amount'}
                          </p>
                          <p className="font-semibold tabular-nums text-neutral-950">
                            {formatBDT(
                              liveOrder.isPreOrder
                                ? liveOrder.advanceRequired ?? 0
                                : liveOrder.total
                            )}
                          </p>
                        </div>
                        {liveOrder.isPreOrder && (
                          <div>
                            <p className="text-neutral-500">Remaining Balance</p>
                            <p className="font-medium tabular-nums text-neutral-800">
                              {formatBDT(liveOrder.remainingBalance ?? 0)}
                            </p>
                          </div>
                        )}
                        {liveOrder.paymentSubmittedAt && (
                          <div>
                            <p className="text-neutral-500">Submitted At</p>
                            <p className="text-neutral-800">
                              {new Date(liveOrder.paymentSubmittedAt).toLocaleString('en-GB')}
                            </p>
                          </div>
                        )}
                      </div>

                      <input
                        type="text"
                        value={paymentNoteDraft}
                        onChange={(e) => setPaymentNoteDraft(e.target.value)}
                        placeholder="Optional note to customer (e.g. reason for rejection or info requested)"
                        className="h-9 w-full rounded border border-neutral-300 bg-white px-2.5 text-xs text-neutral-900"
                      />

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onVerifyOrderPayment(liveOrder.id, 'verify', paymentNoteDraft.trim() || undefined);
                          }}
                          className="h-8 rounded bg-[#16423C] px-3 text-xs font-medium text-white hover:bg-[#0F2F2B]"
                        >
                          Verify Payment
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onVerifyOrderPayment(liveOrder.id, 'reject', paymentNoteDraft.trim() || undefined);
                          }}
                          className="h-8 rounded border border-red-300 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          Reject Payment
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onVerifyOrderPayment(liveOrder.id, 'info_requested', paymentNoteDraft.trim() || undefined);
                          }}
                          className="h-8 rounded border border-amber-300 bg-white px-3 text-xs font-medium text-amber-800 hover:bg-amber-50"
                        >
                          Request Info
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mt-4 rounded-lg border border-neutral-200 bg-[#FAFAFA] p-3.5">
                    <p className="text-xs font-semibold text-neutral-800">
                      Courier &amp; Tracking
                    </p>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <select
                        value={courierDraftName}
                        onChange={(e) => setCourierDraftName(e.target.value)}
                        aria-label="Courier partner"
                        className="h-9 rounded border border-neutral-300 bg-white px-2.5 text-xs text-neutral-900"
                      >
                        {['Steadfast', 'Pathao', 'RedX', 'Sundarban', 'Other'].map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={courierDraftCode}
                        onChange={(e) => setCourierDraftCode(e.target.value)}
                        placeholder="Consignment / tracking code"
                        className="h-9 flex-1 rounded border border-neutral-300 bg-white px-2.5 font-mono text-xs text-neutral-900"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateOrderCourier(
                            liveOrder.id,
                            courierDraftName,
                            courierDraftCode
                          );
                          setInspectingOrder({
                            ...liveOrder,
                            courierName: courierDraftName,
                            trackingCode: courierDraftCode.trim() || undefined,
                          });
                        }}
                        className="h-9 shrink-0 rounded bg-[#16423C] px-3.5 text-xs font-medium text-white hover:bg-[#0F2F2B]"
                      >
                        Save Tracking
                      </button>
                    </div>
                  </div>
                  {liveOrder.notificationStatus && (
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-neutral-600">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5" />
                        {liveOrder.notificationStatus.emailSent ? 'Email sent' : 'Email not sent'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle className="h-3.5 w-3.5" />
                        {liveOrder.notificationStatus.whatsappSent
                          ? 'WhatsApp sent'
                          : 'WhatsApp not sent'}
                      </span>
                    </div>
                  )}
                </>
              );
            })()}

            <ul className="mt-5 divide-y divide-neutral-200 border-y border-neutral-200 text-sm">
              {inspectingOrder.items.map((item) => (
                <li
                  key={`${item.productId}-${item.sku}`}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div>
                    <p className="font-medium text-neutral-900">
                      {item.title} × {item.quantity}
                    </p>
                    <p className="text-xs text-neutral-500">{item.variantLabel}</p>
                  </div>
                  <span className="tabular-nums font-medium">
                    {formatBDT(item.price * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>

            <dl className="mt-4 space-y-1 text-sm tabular-nums">
              <div className="flex justify-between text-neutral-600">
                <dt>Subtotal</dt>
                <dd>{formatBDT(inspectingOrder.subtotal)}</dd>
              </div>
              {inspectingOrder.discount > 0 && (
                <div className="flex justify-between text-[#16423C]">
                  <dt>Discount</dt>
                  <dd>-{formatBDT(inspectingOrder.discount)}</dd>
                </div>
              )}
              <div className="flex justify-between text-neutral-600">
                <dt>Delivery</dt>
                <dd>{formatBDT(inspectingOrder.deliveryFee)}</dd>
              </div>
              <div className="flex justify-between border-t border-neutral-200 pt-2 text-base font-semibold text-neutral-950">
                <dt>Total</dt>
                <dd>{formatBDT(inspectingOrder.total)}</dd>
              </div>
            </dl>

            {confirmOrderEmail && gmailConnected && (
              <div className="mt-4 rounded-md border border-neutral-200 bg-[#FAFAFA] p-3 text-xs text-neutral-700">
                <p>
                  Send Order <strong>#{inspectingOrder.id}</strong> summary to{' '}
                  <strong>{settings.supportEmail}</strong> via Gmail?
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmOrderEmail(false)}
                    className="h-8 rounded border border-neutral-300 bg-white px-3 font-medium text-neutral-700 hover:bg-neutral-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={sendingOrderEmail}
                    onClick={async () => {
                      setSendingOrderEmail(true);
                      await onSendOrderViaGmail(inspectingOrder);
                      setSendingOrderEmail(false);
                      setConfirmOrderEmail(false);
                    }}
                    className="h-8 rounded bg-[#16423C] px-3 font-medium text-white hover:bg-[#0F2F2B] disabled:opacity-60"
                  >
                    {sendingOrderEmail ? 'Sending…' : 'Send Email'}
                  </button>
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-neutral-300 px-4 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Invoice
              </button>
              {gmailConnected && (
                <button
                  type="button"
                  onClick={() => setConfirmOrderEmail(true)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-md border border-neutral-300 px-4 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Email via Gmail
                </button>
              )}
              <a
                href={buildWhatsAppUrl(
                  inspectingOrder.phone,
                  buildOrderCustomerMessage(
                    orders.find((o) => o.id === inspectingOrder.id) ?? inspectingOrder,
                    settings.storeName
                  )
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#15803D] px-4 text-xs font-medium text-white hover:bg-[#166534]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Message Customer
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Bulk CSV Product Upload Modal */}
      {csvModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-[2px]">
          <div className="relative my-8 w-full max-w-2xl rounded-xl bg-white p-6 shadow-2xl sm:p-8 space-y-5">
            <button
              type="button"
              onClick={() => setCsvModalOpen(false)}
              aria-label="Close bulk CSV modal"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100"
            >
              <X className="h-5 w-5" />
            </button>

            <div>
              <p className="text-xs font-medium text-[#16423C]">Bulk Catalog Import</p>
              <h2 className="mt-1 font-display text-2xl font-medium text-neutral-950">
                {csvTargetCategory
                  ? `Upload ${csvTargetCategory} CSV`
                  : 'Upload Products via CSV'}
              </h2>
              <p className="mt-1 text-sm text-neutral-500">
                Choose a single CSV file, multiple CSV files, or an entire folder. Matching SKUs update existing items automatically.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-[#FAFAFA] px-4 py-3 text-xs text-neutral-600">
              <div className="flex flex-wrap items-center gap-2">
                <label className="font-medium text-neutral-700" htmlFor="csv-target-cat">
                  Import Category:
                </label>
                <select
                  id="csv-target-cat"
                  value={csvTargetCategory ?? 'auto'}
                  onChange={(e) => {
                    const val = e.target.value === 'auto' ? null : (e.target.value as ProductCategory);
                    setCsvTargetCategory(val);
                    if (csvResult && csvResult.products.length > 0 && val) {
                      setCsvResult({
                        ...csvResult,
                        products: csvResult.products.map((p) => ({
                          ...p,
                          category: val,
                          featured: val === 'Trending Product' ? true : p.featured,
                        })),
                      });
                    }
                  }}
                  className="h-8 rounded border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-900"
                >
                  <option value="auto">Auto-detect from CSV column</option>
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => downloadProductCSVTemplate(csvTargetCategory ?? undefined)}
                className="inline-flex h-8 items-center gap-1.5 rounded border border-neutral-300 bg-white px-3 font-medium text-neutral-800 hover:bg-neutral-100"
              >
                <Download className="h-3.5 w-3.5" />
                {csvTargetCategory ? `Download ${csvTargetCategory} Template` : 'Download Template'}
              </button>
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files?.length) {
                  handleCSVFilesSelect(e.dataTransfer.files);
                }
              }}
              className="flex flex-col items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-[#FAFAFA] px-6 py-8 text-center transition-colors hover:border-[#16423C] hover:bg-[#F4F8F6]"
            >
              <Upload className="h-7 w-7 text-[#16423C]" />
              <p className="mt-2 text-sm font-medium text-neutral-900">
                {csvFileName || 'Drag & drop CSV file(s) here or choose below'}
              </p>
              <p className="mt-1 text-xs text-neutral-500">
                {csvTargetCategory
                  ? `Every imported row will be saved under "${csvTargetCategory}" (category column optional)`
                  : 'Columns: sku, title, category, price, stock, variants, images'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-[#16423C] px-4 text-xs font-medium text-white hover:bg-[#0F2F2B]">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Select CSV File(s)
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) handleCSVFilesSelect(e.target.files);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-4 text-xs font-medium text-neutral-800 hover:bg-neutral-100"
                >
                  <Folder className="h-3.5 w-3.5 text-[#16423C]" />
                  Upload Folder
                </button>
                <input
                  ref={(el) => {
                    folderInputRef.current = el;
                    if (el) {
                      el.setAttribute('webkitdirectory', '');
                      el.setAttribute('directory', '');
                    }
                  }}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) handleCSVFilesSelect(e.target.files);
                  }}
                />
              </div>
            </div>

            {csvResult && (
              <div className="space-y-3">
                {csvResult.errors.length > 0 && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    {csvResult.errors.map((err, i) => (
                      <p key={i}>{err}</p>
                    ))}
                  </div>
                )}

                {csvResult.products.length > 0 && (
                  <div className="overflow-hidden rounded-lg border border-neutral-200">
                    <div className="border-b border-neutral-200 bg-[#FAFAFA] px-4 py-2 text-xs font-medium text-neutral-700">
                      Ready to import {csvResult.products.length} product
                      {csvResult.products.length === 1 ? '' : 's'}
                    </div>
                    <div className="max-h-56 overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-neutral-100 text-neutral-500">
                          <tr>
                            <th className="py-2 pl-4 pr-2 font-medium">SKU</th>
                            <th className="py-2 px-2 font-medium">Title</th>
                            <th className="py-2 px-2 font-medium">Category</th>
                            <th className="py-2 px-2 font-medium text-right">Price</th>
                            <th className="py-2 pl-2 pr-4 font-medium text-right">Stock</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-100">
                          {csvResult.products.map((p) => (
                            <tr key={p.id}>
                              <td className="py-2 pl-4 pr-2 font-mono text-neutral-600">{p.sku}</td>
                              <td className="py-2 px-2 font-medium text-neutral-900">{p.title}</td>
                              <td className="py-2 px-2 text-neutral-600">{p.category}</td>
                              <td className="py-2 px-2 text-right tabular-nums text-neutral-900">
                                {formatBDT(p.price)}
                              </td>
                              <td className="py-2 pl-2 pr-4 text-right tabular-nums text-neutral-600">
                                {p.stock}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-neutral-200 pt-4">
              <button
                type="button"
                onClick={() => setCsvModalOpen(false)}
                className="h-10 rounded-md border border-neutral-300 px-4 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!csvResult || csvResult.products.length === 0}
                onClick={handleConfirmCSVImport}
                className="h-10 rounded-md bg-[#16423C] px-5 text-sm font-semibold text-white hover:bg-[#0F2F2B] disabled:opacity-40"
              >
                Import {csvResult && csvResult.products.length > 0 ? `${csvResult.products.length} ` : ''}Products
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hero Trending Slider Bulk CSV Import Modal */}
      {heroCsvModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[2px]">
          <div className="relative my-8 w-full max-w-3xl rounded-xl bg-white p-6 shadow-2xl sm:p-8 space-y-5">
            <button
              type="button"
              onClick={() => setHeroCsvModalOpen(false)}
              aria-label="Close hero slider CSV modal"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100"
            >
              <X className="h-5 w-5" />
            </button>

            <div>
              <p className="text-xs font-medium text-[#16423C]">Hero Trending Slider</p>
              <h2 className="mt-1 font-display text-2xl font-medium text-neutral-950">
                Bulk CSV Upload
              </h2>
              <p className="mt-1 text-sm text-neutral-500">
                Upload a CSV containing SKU or product ID, product name, image URL, destination URL, display order, and active status.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-[#FAFAFA] px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <label className="font-medium text-neutral-700">Import mode:</label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-neutral-800">
                  <input
                    type="radio"
                    name="hero-csv-mode"
                    checked={heroCsvMode === 'append'}
                    onChange={() => {
                      setHeroCsvMode('append');
                      setHeroCsvReplaceConfirmed(false);
                    }}
                    className="accent-[#16423C]"
                  />
                  Append new slides
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-neutral-800">
                  <input
                    type="radio"
                    name="hero-csv-mode"
                    checked={heroCsvMode === 'replace'}
                    onChange={() => setHeroCsvMode('replace')}
                    className="accent-[#16423C]"
                  />
                  Replace all existing
                </label>
              </div>
              <button
                type="button"
                onClick={downloadHeroSlidesCSVTemplate}
                className="inline-flex h-8 items-center gap-1 rounded border border-neutral-300 bg-white px-2.5 font-medium text-neutral-700 hover:bg-neutral-100"
              >
                <Download className="h-3.5 w-3.5" />
                Download Sample CSV
              </button>
            </div>

            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-neutral-300 bg-[#FAFAFA] px-4 py-7 text-center hover:border-[#16423C]/50">
              <Upload className="h-6 w-6 text-[#16423C]" />
              <span className="text-sm font-medium text-neutral-900">
                {heroCsvFileName || 'Choose a .csv file for Hero Trending Slides'}
              </span>
              <span className="text-xs text-neutral-500">
                Headers supported: sku, productName, imageUrl, destinationUrl, eyebrow, subtitle, ctaLabel, category, displayOrder, active
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setHeroCsvFileName(file.name);
                  const reader = new FileReader();
                  reader.onload = () => {
                    setHeroCsvRawText(typeof reader.result === 'string' ? reader.result : '');
                  };
                  reader.readAsText(file);
                }}
              />
            </label>

            {heroCsvPreview && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-3 text-xs font-medium">
                  <span className="rounded bg-[#EEF4F2] px-2.5 py-1 text-[#16423C]">
                    Valid rows: {heroCsvPreview.validSlides.length}
                  </span>
                  <span className="rounded bg-red-50 px-2.5 py-1 text-red-700">
                    Invalid / skipped: {heroCsvPreview.rows.filter((r) => !r.valid).length}
                  </span>
                </div>

                {heroCsvPreview.errors.length > 0 && (
                  <div className="max-h-32 overflow-y-auto rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700 space-y-1">
                    {heroCsvPreview.errors.map((err, i) => (
                      <p key={`hero-err-${i}`}>{err}</p>
                    ))}
                  </div>
                )}

                {heroCsvPreview.validSlides.length > 0 && (
                  <div className="overflow-hidden rounded-lg border border-neutral-200">
                    <div className="max-h-56 overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 border-b border-neutral-200 bg-[#FAFAFA] text-neutral-500">
                          <tr>
                            <th className="py-2 pl-3 pr-2 font-medium">Order</th>
                            <th className="py-2 px-2 font-medium">Title / SKU</th>
                            <th className="py-2 px-2 font-medium">Link</th>
                            <th className="py-2 pl-2 pr-3 font-medium text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-100">
                          {heroCsvPreview.validSlides.map((s) => (
                            <tr key={s.id}>
                              <td className="py-2 pl-3 pr-2 tabular-nums text-neutral-600">
                                {s.displayOrder ?? 1}
                              </td>
                              <td className="py-2 px-2">
                                <p className="font-medium text-neutral-900">{s.title}</p>
                                {s.sku && (
                                  <p className="font-mono text-[10px] text-neutral-500">{s.sku}</p>
                                )}
                              </td>
                              <td className="py-2 px-2 text-neutral-600 truncate max-w-[200px]">
                                {s.destinationUrl || s.category || 'Catalog'}
                              </td>
                              <td className="py-2 pl-2 pr-3 text-right">
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                    s.active === false
                                      ? 'bg-neutral-100 text-neutral-500'
                                      : 'bg-[#EEF4F2] text-[#16423C]'
                                  }`}
                                >
                                  {s.active === false ? 'Inactive' : 'Active'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {heroCsvMode === 'replace' && heroCsvPreview.validSlides.length > 0 && (
                  <label className="flex cursor-pointer items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <input
                      type="checkbox"
                      checked={heroCsvReplaceConfirmed}
                      onChange={(e) => setHeroCsvReplaceConfirmed(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[#16423C]"
                    />
                    <span>
                      I confirm replacing all <strong>{draftSettings.heroSlides.length}</strong> existing hero slider entries with these <strong>{heroCsvPreview.validSlides.length}</strong> imported slides.
                    </span>
                  </label>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-neutral-200 pt-4">
              <button
                type="button"
                onClick={() => setHeroCsvModalOpen(false)}
                className="h-10 rounded-md border border-neutral-300 px-4 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  !heroCsvPreview ||
                  heroCsvPreview.validSlides.length === 0 ||
                  (heroCsvMode === 'replace' && !heroCsvReplaceConfirmed)
                }
                onClick={() => {
                  if (!heroCsvPreview || heroCsvPreview.validSlides.length === 0) return;
                  const imported = heroCsvPreview.validSlides;
                  const invalidCount = heroCsvPreview.rows.filter((r) => !r.valid).length;
                  const nextSlides =
                    heroCsvMode === 'replace'
                      ? imported
                      : [...draftSettings.heroSlides, ...imported];
                  const nextSettings: StoreSettings = {
                    ...draftSettings,
                    heroSlides: nextSlides,
                  };
                  setDraftSettings(nextSettings);
                  onSaveSettings(nextSettings);
                  setHeroCsvReport(
                    `Imported ${imported.length} hero slide${imported.length === 1 ? '' : 's'} (${heroCsvMode === 'replace' ? 'replaced existing' : 'appended'})` +
                      (invalidCount > 0 ? `. Skipped ${invalidCount} invalid/duplicate row${invalidCount === 1 ? '' : 's'}.` : '.')
                  );
                  setHeroCsvModalOpen(false);
                }}
                className="h-10 rounded-md bg-[#16423C] px-5 text-sm font-semibold text-white hover:bg-[#0F2F2B] disabled:opacity-40"
              >
                Confirm Import
                {heroCsvPreview && heroCsvPreview.validSlides.length > 0
                  ? ` (${heroCsvPreview.validSlides.length})`
                  : ''}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
