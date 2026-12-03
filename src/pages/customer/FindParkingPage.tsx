import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  MapPin,
  Navigation,
  Loader2,
  AlertCircle,
  ChevronDown,
  ChevronsUpDown,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Check,
  Plus,
  Minus,
  Crosshair,
  Star,
  Zap,
  SquareParking,
  X,
  Search,
  Clock,
  Layers,
  ChevronRight,
  Car,
  ShieldCheck,
  Bookmark,
  Share2,
  Phone,
  CreditCard,
  Camera,
  Maximize2,
  SlidersHorizontal,
} from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import DynamicPricingBadge from '@/components/lot-detail/DynamicPricingBadge';
import PendingBookingBanner from '@/components/booking/PendingBookingBanner';
import { useThemeStore } from '@/stores/useThemeStore';
import { AccessibleDialog } from '@/components/common/AccessibleDialog';
import { ParkingSpotService, ParkingFacilityInfoDto, ParkingFloorSummaryDto } from '@/services/api/parking-spot.service';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { NavigationService } from '@/services/api/navigation.service';
import { useVehicleLocation } from '@/hooks/useVehicleLocation';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import type { LotPricingPolicy } from '@/domain/entities/pricing-policy.entity';
import type { ParkingLot } from '@/domain/entities/parking-lot.entity';
import { monthlySubscriptionRoute } from '@/utils/monthlySubscriptionRoute';

const firstBlockText = (p: LotPricingPolicy) => `${p.firstBlockPrice.toLocaleString('vi-VN')} đ/${p.firstBlockMinutes} phút`;

export interface ParkingLotSummary {
  id: string;
  name: string;
  distance: string;
  distanceKind?: string;
  distanceMeters: number;
  availableSpots: number;
  totalSpots: number;
  priceDisplay: string;
  unitPrice: string;
  hourlyPrice?: number | null;
  capacityText: string;
  openingHours: string;
  address: string;
  rating: number;
  reviewsCount: number;
  thumbnail: string;
  routeId: string;
  lat: number;
  lng: number;
  hasCanopy: boolean;
  isIndoor: boolean;
  hasEV: boolean;
  isOpen: boolean;
  status: 'available' | 'occupied' | 'warning' | 'closed';
  tags: string[];
  haversineMeters?: number;
  haversineText?: string;
}

export const PARKING_LOTS: ParkingLotSummary[] = [
  {
    id: 'lot-central',
    name: 'Bãi xe nhiều tầng A',
    distance: '600 m',
    distanceMeters: 600,
    availableSpots: 12,
    totalSpots: 120,
    priceDisplay: '30.000 đ/90 phút',
    unitPrice: '30.000 đ',
    hourlyPrice: 20000,
    capacityText: '120 ô',
    openingHours: '24/7',
    address: '332 Tô Hiến Thành, Diên Hồng, Hồ Chí Minh 700000, Việt Nam',
    rating: 4.9,
    reviewsCount: 342,
    thumbnail: '/parking_cctv.jpg',
    routeId: 'lot-central',
    lat: 10.7730,
    lng: 106.6628,
    hasCanopy: true,
    isIndoor: true,
    hasEV: false,
    isOpen: true,
    status: 'available',
    tags: ['Bãi trong nhà', 'Có mái che'],
  },
  {
    id: 'lot-outdoor',
    name: 'Bãi xe ngoài trời B',
    distance: '1,8 km',
    distanceMeters: 1800,
    availableSpots: 68,
    totalSpots: 200,
    priceDisplay: '25.000 đ/90 phút',
    unitPrice: '25.000 đ',
    hourlyPrice: 15000,
    capacityText: '200 ô',
    openingHours: '24/7',
    address: '550 Cách Mạng Tháng Tám, Nhiêu Lộc, Hồ Chí Minh, Việt Nam',
    rating: 4.8,
    reviewsCount: 189,
    thumbnail: '/lot-outdoor-b.jpg',
    routeId: 'lot-outdoor',
    lat: 10.7853,
    lng: 106.6676,
    hasCanopy: true,
    isIndoor: false,
    hasEV: true,
    isOpen: true,
    status: 'available',
    tags: ['Có sạc EV', 'Có mái che', 'Không gian mở'],
  },
  {
    id: 'lot-underground',
    name: 'Bãi xe ngầm C (SPACEIN Tower)',
    distance: '2,2 km',
    distanceMeters: 2200,
    availableSpots: 185,
    totalSpots: 272,
    priceDisplay: '30.000 đ/90 phút',
    unitPrice: '30.000 đ',
    hourlyPrice: 20000,
    capacityText: '272 ô',
    openingHours: '24/7',
    address: '12 Lê Duẩn, Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    rating: 4.9,
    reviewsCount: 215,
    thumbnail: '/lot-underground.jpg',
    routeId: 'lot-underground',
    lat: 10.7801,
    lng: 106.6992,
    hasCanopy: true,
    isIndoor: true,
    hasEV: true,
    isOpen: true,
    status: 'available',
    tags: ['Bãi trong nhà', 'Có sạc EV'],
  },
  {
    id: 'lot-diagonal',
    name: 'Bãi xe ngoài trời D',
    distance: '8,5 km',
    distanceMeters: 8500,
    availableSpots: 62,
    totalSpots: 144,
    priceDisplay: '25.000 đ/90 phút',
    unitPrice: '25.000 đ',
    hourlyPrice: 15000,
    capacityText: '144 ô',
    openingHours: '24/7',
    address: '1 Võ Văn Ngân, Phường Linh Chiểu, TP. Thủ Đức, TP. Hồ Chí Minh',
    rating: 4.8,
    reviewsCount: 95,
    thumbnail: '/lot-outdoor-d.jpg',
    routeId: 'lot-diagonal',
    lat: 10.8505,
    lng: 106.7717,
    hasCanopy: false,
    isIndoor: false,
    hasEV: true,
    isOpen: true,
    status: 'available',
    tags: ['Ngoài trời', 'Có sạc EV', 'Không gian mở'],
  },
];

const LEAFLET_CSS_URL = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const LEAFLET_JS_URL = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const MAPLIBRE_CSS_URL = 'https://unpkg.com/maplibre-gl@3.6.2/dist/maplibre-gl.css';
const MAPLIBRE_JS_URL = 'https://unpkg.com/maplibre-gl@3.6.2/dist/maplibre-gl.js';
const MAPLIBRE_LEAFLET_URL = 'https://unpkg.com/@maplibre/maplibre-gl-leaflet@0.0.21/leaflet-maplibre-gl.js';

const mapScripts = new Map<string, Promise<void>>();

const loadMapScript = (src: string) => {
  const existing = mapScripts.get(src);
  if (existing) return existing;

  const loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error(`Failed to load ${src}`));
    };
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    mapScripts.delete(src);
    throw error;
  });
  mapScripts.set(src, loading);
  return loading;
};

const loadMapStylesheet = (href: string) => {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
};

const ensurePreconnect = (href: string) => {
  if (typeof document === 'undefined' || document.querySelector(`link[rel="preconnect"][href="${href}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'preconnect';
  link.href = href;
  link.crossOrigin = 'anonymous';
  document.head.appendChild(link);
};

const GOONG_MAPTILES_KEY = import.meta.env.VITE_GOONG_MAPTILES_KEY || '';

const addMapLayer = (L: any, map: any, currentTheme: string) => {

  // Dùng Goong Map Vector Tiles nếu đã cấu hình key và có L.maplibreGL
  if (GOONG_MAPTILES_KEY && typeof L.maplibreGL === 'function') {
    const styleUrl = currentTheme === 'dark'
      ? `https://tiles.goong.io/assets/goong_map_dark.json?api_key=${GOONG_MAPTILES_KEY}`
      : `https://tiles.goong.io/assets/goong_map_web.json?api_key=${GOONG_MAPTILES_KEY}`;
    try {
      return L.maplibreGL({
        style: styleUrl,
        fadeDuration: 0,
        maxTileCacheSize: 50,
        collectResourceTiming: false,
        transformRequest: (url: string, resourceType?: string) => {
          if (
            (resourceType === 'SpriteImage' || resourceType === 'SpriteJSON') &&
            url.includes('tiles.goong.io') &&
            url.includes('@2x.')
          ) {
            return { url: url.replace('@2x.', '.') };
          }
          return { url };
        },
      }).addTo(map);
    } catch (error) {
      console.warn('[FindParkingPage] Vector map unavailable:', error);
    }
  }

  // Fallback sang OpenStreetMap & ESRI Canvas (miễn phí, không watermark, tiếng Việt)
  const fallbackUrl = currentTheme === 'dark'
    ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{x}/{y}'
    : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  return L.tileLayer(fallbackUrl, {
    maxZoom: 19,
    subdomains: 'abc',
  }).addTo(map);
};

const PRICE_MIN = 0;
const PRICE_MAX = 60000;
const PRICE_STEP = 5000;
type LotEtaMap = Record<string, { distanceText: string; durationText: string; distanceMeters: number }>;
const EMPTY_ETA_MAP: LotEtaMap = {};
const FACILITY_CODES = {
  'lot-central': 'bai-xe-nguyen-hue',
  'lot-outdoor': 'lot-outdoor',
  'lot-underground': 'lot-underground',
  'lot-diagonal': 'lot-diagonal',
};
type FacilityLotId = keyof typeof FACILITY_CODES;

interface SavedFindParkingState {
  isSidebarOpen?: boolean;
  searchQuery?: string;
  activeFilter?: 'all' | 'open' | 'available' | 'canopy' | 'ev' | 'indoor';
  selectedTags?: string[];
  selectedLotId?: string | null;
  isDetailOpen?: boolean;
}

const getSavedFindState = (): SavedFindParkingState | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem('find_parking_state');
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return null;
};

export default function FindParkingPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const theme = useThemeStore((state) => state.theme);

  const urlQuery = searchParams.get('q') || searchParams.get('search') || '';
  const urlLotId = searchParams.get('lotId')?.trim().toLowerCase() || '';
  const savedState = useMemo(() => getSavedFindState(), []);

  // Search & Filter State (tự động đồng bộ với ô tìm kiếm ngoài Landing Page và khôi phục khi quay lại)
  const [searchQuery, setSearchQuery] = useState(() => {
    if (urlQuery || urlLotId) return urlQuery;
    return savedState?.searchQuery ?? '';
  });
  const [activeFilter, setActiveFilter] = useState<'all' | 'open' | 'available' | 'canopy' | 'ev' | 'indoor'>(savedState?.activeFilter ?? 'all');
  const [selectedTags, setSelectedTags] = useState<string[]>(savedState?.selectedTags ?? []);
  const [minPrice, setMinPrice] = useState<number>(PRICE_MIN);
  const [maxPrice, setMaxPrice] = useState<number>(PRICE_MAX);

  const selectedPriceRange = useMemo<'all' | 'under20k' | '20k-40k' | 'above40k' | 'custom'>(() => {
    if (minPrice === PRICE_MIN && maxPrice === PRICE_MAX) return 'all';
    if (minPrice === PRICE_MIN && maxPrice === 20000) return 'under20k';
    if (minPrice === 20000 && maxPrice === 40000) return '20k-40k';
    if (minPrice === 40000 && maxPrice === PRICE_MAX) return 'above40k';
    return 'custom';
  }, [minPrice, maxPrice]);

  const handleSetPresetPrice = useCallback((preset: 'all' | 'under20k' | '20k-40k' | 'above40k') => {
    if (preset === 'all') {
      setMinPrice(PRICE_MIN);
      setMaxPrice(PRICE_MAX);
    } else if (preset === 'under20k') {
      setMinPrice(PRICE_MIN);
      setMaxPrice(20000);
    } else if (preset === '20k-40k') {
      setMinPrice(20000);
      setMaxPrice(40000);
    } else if (preset === 'above40k') {
      setMinPrice(40000);
      setMaxPrice(PRICE_MAX);
    }
  }, []);

  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);
  const filterDropdownRef = useRef<HTMLDivElement>(null);
  const [selectedLotId, setSelectedLotId] = useState<string | null>(urlLotId ? null : savedState?.selectedLotId ?? null);
  const [isDetailOpen, setIsDetailOpen] = useState(!urlLotId && (savedState?.isDetailOpen ?? false));
  const [isDetailExiting, setIsDetailExiting] = useState(false);
  const exitTimeoutRef = useRef<any>(null);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [sortBy, setSortBy] = useState<'distance' | 'price' | 'available' | 'rating'>('distance');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isSortMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(e.target as Node)) {
        setIsSortMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsSortMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSortMenuOpen]);
  const [isFilterExpanded, setIsFilterExpanded] = useState(false);
  const [selectedRadius, setSelectedRadius] = useState<number | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    if (urlQuery || urlLotId) return true;
    return savedState?.isSidebarOpen ?? false;
  });

  const [hasOpenedSidebar, setHasOpenedSidebar] = useState(isSidebarOpen);

  const openSidebar = useCallback(() => {
    setIsSidebarOpen(true);
    setHasOpenedSidebar(true);
  }, []);

  // Khi URL search query thay đổi (từ landing page hoặc navigation ngoài)
  useEffect(() => {
    const q = searchParams.get('q') || searchParams.get('search');
    if (q !== null || urlLotId) {
      setSearchQuery(q || '');
      openSidebar();
    }
  }, [searchParams, openSidebar, urlLotId]);
  const filterChipBase = 'min-h-9 px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-all border rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-accent)] inline-flex items-center';
  const inactiveFilterChip = 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-main)]';
  const activeFilterChip = 'bg-[var(--primary)] text-[var(--on-primary)] border-[var(--primary)] font-semibold shadow-2xs';

  const toggleFilterTag = useCallback((tag: string) => {
    setActiveFilter('all');
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }, []);

  const clearAllFilters = useCallback(() => {
    setActiveFilter('all');
    setSelectedTags([]);
    setSelectedRadius(null);
    setMinPrice(PRICE_MIN);
    setMaxPrice(PRICE_MAX);
  }, []);

  const activeFilterCount = useMemo(() => {
    const set = new Set(selectedTags);
    if (activeFilter !== 'all') set.add(activeFilter);
    if (selectedRadius !== null) set.add(`radius-${selectedRadius}`);
    if (minPrice > PRICE_MIN || maxPrice < PRICE_MAX) set.add(`price-${minPrice}-${maxPrice}`);
    return set.size;
  }, [selectedTags, activeFilter, selectedRadius, minPrice, maxPrice]);

  // Lưu trạng thái tìm kiếm vào sessionStorage để khi vào bãi đỗ và quay ra vẫn giữ nguyên giao diện
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(
        'find_parking_state',
        JSON.stringify({
          isSidebarOpen,
          searchQuery,
          activeFilter,
          selectedTags,
          selectedLotId,
          isDetailOpen,
        })
      );
    } catch {
      // ignore
    }
  }, [isSidebarOpen, searchQuery, activeFilter, selectedTags, selectedLotId, isDetailOpen]);

  // Helper phân loại 2 trạng thái: Hết chỗ (Đỏ: full) và Còn chỗ (Xanh: available)
  const getLotAvailabilityStatus = useCallback((lot?: ParkingLotSummary | null): 'full' | 'available' => {
    if (!lot) return 'available';
    return typeof lot.availableSpots === 'number' && lot.availableSpots === 0 ? 'full' : 'available';
  }, []);

  // Helper xác định chính xác bãi đỗ xe đã hết chỗ (chỉ khi availableSpots === 0)
  const isLotFull = useCallback((lot?: ParkingLotSummary | null): boolean => {
    return getLotAvailabilityStatus(lot) === 'full';
  }, [getLotAvailabilityStatus]);

  // Đóng dropdown bộ lọc khi click ra ngoài
  useEffect(() => {
    if (!isFilterDropdownOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(e.target as Node)) {
        setIsFilterDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isFilterDropdownOpen]);

  // Leaflet map instance refs
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersRef = useRef(new Map<string, { marker: any; appearance: string }>());
  const vehicleMarkerRef = useRef<any>(null);
  const radiusCircleRef = useRef<any>(null);
  const tileLayerRef = useRef<any>(null);
  const [isMapReady, setIsMapReady] = useState(false);
  const [isMapUnavailable, setIsMapUnavailable] = useState(false);

  // Hook quản lý định vị xe của người dùng
  const {
    location: userLocation,
    isLocating: isLocatingVehicle,
    requestLocation: locateVehicle,
    error: vehicleLocationError,
  } = useVehicleLocation(true);

  const [showLocationErrorToast, setShowLocationErrorToast] = useState(false);
  const [facilityInfoMap, setFacilityInfoMap] = useState<Record<string, ParkingFacilityInfoDto>>({});
  const [facilityError, setFacilityError] = useState(false);
  // Current tariff per lot from the Parking service, so the card shows what the exit gate and Navi charge
  const [pricingMap, setPricingMap] = useState<Record<string, LotPricingPolicy>>({});
  // Card id -> backend lot id (Guid), needed to ask whether the lot is raising its price
  const [apiLotIds, setApiLotIds] = useState<Record<string, string>>({});
  const [linkedLot, setLinkedLot] = useState<{
    lot: ParkingLot;
    facility: ParkingFacilityInfoDto | null;
    pricing: LotPricingPolicy | null;
  } | null>(null);
  const configuredLot = urlLotId ? PARKING_LOTS.find(lot =>
    [lot.id, lot.routeId, FACILITY_CODES[lot.id as FacilityLotId], facilityInfoMap[lot.id]?.id, apiLotIds[lot.id]]
      .some(id => id?.toLowerCase() === urlLotId)
  ) : undefined;
  const linkedLotData = !configuredLot && linkedLot?.lot.id.toLowerCase() === urlLotId ? linkedLot : null;
  useEffect(() => {
    if (configuredLot || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(urlLotId)) return;
    let disposed = false;
    void Promise.allSettled([
      ParkingLotService.getLotById(urlLotId),
      ParkingSpotService.getFacilityInfo(urlLotId),
      ParkingLotService.getCurrentPricing(urlLotId),
    ]).then(([lot, facility, pricing]) => {
      if (disposed || lot.status !== 'fulfilled' || lot.value?.id.toLowerCase() !== urlLotId) return;
      setLinkedLot({
        lot: lot.value,
        facility: facility.status === 'fulfilled' && facility.value?.id.toLowerCase() === urlLotId ? facility.value : null,
        pricing: pricing.status === 'fulfilled' ? pricing.value : null,
      });
    });
    return () => { disposed = true; };
  }, [configuredLot, urlLotId]);
  const [loadedEta, setLoadedEta] = useState<{ lat: number; lng: number; values: LotEtaMap }>();
  const etaOriginLat = userLocation?.lat ?? 10.7760;
  const etaOriginLng = userLocation?.lng ?? 106.7000;
  const etaMap = loadedEta?.lat === etaOriginLat && loadedEta.lng === etaOriginLng
    ? loadedEta.values
    : EMPTY_ETA_MAP;

  // Đồng bộ số chỗ trống và thông tin thực tế từ database cho từng bãi xe bên ngoài
  const syncedLots = useMemo(() => {
    const origin = userLocation;

    const lots = PARKING_LOTS.map<ParkingLotSummary>((lot) => {
      const dbInfo = facilityInfoMap[lot.id];
      const eta = etaMap[lot.id];

      // Tính khoảng cách Haversine đường chim bay thực tế
      const haversineMeters = origin
        ? NavigationService.calculateHaversineDistance(origin.lat, origin.lng, lot.lat, lot.lng)
        : lot.distanceMeters;
      const haversineText = origin
        ? NavigationService.formatDistance(haversineMeters)
        : lot.distance;

      const distance = eta?.distanceText || haversineText;
      const distanceMeters = eta?.distanceMeters || haversineMeters;
      // Goong gives the driving distance once it answers; until then it is straight-line, so say which (personas 29/10: "4,31 km became 21,31 km")
      const distanceKind = eta?.distanceText ? 'đường đi' : 'đường chim bay';
      const pricing = pricingMap[lot.id];
      const priceDisplay = pricing ? firstBlockText(pricing) : lot.priceDisplay;

      if (!dbInfo) {
        return {
          ...lot,
          priceDisplay,
          distance,
          distanceKind,
          distanceMeters,
          haversineMeters,
          haversineText,
        };
      }

      const liveAvailable = dbInfo.availableSlots ?? lot.availableSpots;
      const liveTotal = dbInfo.totalCapacity || lot.totalSpots;

      return {
        ...lot,
        name: dbInfo.name || lot.name,
        address: dbInfo.address || lot.address,
        priceDisplay,
        distance,
        distanceKind,
        distanceMeters,
        haversineMeters,
        haversineText,
        availableSpots: liveAvailable,
        totalSpots: liveTotal,
        capacityText: `${liveTotal} ô`,
        rating: dbInfo.rating ?? lot.rating,
        reviewsCount: dbInfo.reviewCount ?? lot.reviewsCount,
        status: (liveAvailable > 0 ? 'available' : 'occupied') as 'available' | 'occupied',
      };
    });
    if (linkedLotData) {
      const { lot, facility, pricing } = linkedLotData;
      const total = facility?.totalCapacity ?? lot.slots?.total ?? lot.totalCapacity;
      const available = facility?.availableSlots ?? lot.slots?.available ?? 0;
      const isOpen = lot.isActive && lot.status === 'Open';
      const meters = origin ? NavigationService.calculateHaversineDistance(
        origin.lat, origin.lng, lot.latitude, lot.longitude,
      ) : lot.distanceMeters ?? 0;
      lots.push({
        id: lot.id, routeId: lot.id, name: lot.name, address: lot.address,
        lat: lot.latitude, lng: lot.longitude, availableSpots: available, totalSpots: total,
        distance: origin ? NavigationService.formatDistance(meters) : lot.distanceText || '—',
        distanceMeters: meters, capacityText: `${total} ô`,
        priceDisplay: pricing ? firstBlockText(pricing) : 'Chưa cập nhật',
        unitPrice: '', hourlyPrice: lot.hourlyPrice,
        openingHours: lot.is24Hours ? '24/7' : [lot.openTime, lot.closeTime].filter(Boolean).join(' – '),
        rating: facility?.rating ?? 0, reviewsCount: facility?.reviewCount ?? 0,
        thumbnail: facility?.imageUrl || '/parking_cctv.jpg',
        hasCanopy: lot.isCovered, isIndoor: lot.isCovered, hasEV: lot.hasEvCharging ?? false,
        isOpen, status: !isOpen ? 'closed' : available > 0 ? 'available' : 'occupied', tags: [],
      });
    }
    return lots;
  }, [facilityInfoMap, pricingMap, etaMap, userLocation, linkedLotData]);

  // Selected Lot object
  const selectedLot = useMemo<ParkingLotSummary | null>(() => {
    if (!selectedLotId) return null;
    return syncedLots.find((l) => l.id === selectedLotId) || null;
  }, [syncedLots, selectedLotId]);

  const [detailTab, setDetailTab] = useState<'overview' | 'pricing'>('overview');
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [isCopiedShare, setIsCopiedShare] = useState(false);
  const [isFloorsExpanded, setIsFloorsExpanded] = useState(true);

  useEffect(() => {
    const lotIds = Object.keys(FACILITY_CODES) as FacilityLotId[];
    const lotByServerId = new Map<string, FacilityLotId>(
      lotIds.flatMap((id) => [[id, id], [FACILITY_CODES[id], id]] as const),
    );
    const lotByFloorId = new Map<string, FacilityLotId>();
    const pending = new Set<FacilityLotId>(lotIds);
    const pendingFloors = new Set<string>();
    let refreshAll = false;
    let disposed = false;
    let inFlight = false;
    let hasLoadedOnce = false;
    let timer: number | undefined;

    const scheduleRefresh = () => {
      if (timer !== undefined || inFlight || disposed) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        void loadFacilities();
      }, 250);
    };

    const loadFacilities = async () => {
      // A paired slot event may identify a floor before the batch starts.
      for (const floorId of pendingFloors) {
        const lotId = lotByFloorId.get(floorId);
        if (lotId) pending.add(lotId);
        else refreshAll = true;
      }
      const isSignalRRefresh = hasLoadedOnce;
      hasLoadedOnce = true;
      const requested = refreshAll ? lotIds : [...pending];
      pending.clear();
      pendingFloors.clear();
      refreshAll = false;

      inFlight = true;
      let hasFacilityInfo = false;
      const canBatch = requested.length > 1 && typeof ParkingSpotService.getBatchFacilityInfo === 'function';
      if (canBatch) {
        const codes = requested.map((id) => FACILITY_CODES[id]);
        const batchResult = await ParkingSpotService.getBatchFacilityInfo(codes, { bypassCache: isSignalRRefresh });
        if (!disposed) {
          const updates: Record<string, ParkingFacilityInfoDto> = {};
          for (const id of requested) {
            const info = batchResult[FACILITY_CODES[id]] ?? batchResult[id];
            if (!info) continue;
            if (info.id) lotByServerId.set(info.id.toLowerCase(), id);
            hasFacilityInfo = true;
            updates[id] = info;
          }
          if (hasFacilityInfo) {
            setFacilityError(false);
            setFacilityInfoMap((prev) => ({ ...prev, ...updates }));
          }
        }
      } else {
        await Promise.allSettled(requested.map(async (id) => {
          const info = await ParkingSpotService.getFacilityInfo(FACILITY_CODES[id]);
          if (disposed || !info) return;

          if (info.id) lotByServerId.set(info.id.toLowerCase(), id);
          hasFacilityInfo = true;
          setFacilityError(false);
          setFacilityInfoMap((prev) => ({ ...prev, [id]: info }));
        }));
      }
      inFlight = false;
      if (disposed) return;

      if (!hasFacilityInfo && requested.length === lotIds.length) {
        setFacilityError(true);
      }
      if (refreshAll || pending.size || pendingFloors.size) scheduleRefresh();
    };

    void loadFacilities();
    const unsubSlot = SignalRService.onSlotStatusChanged((slot) => {
      const serverId = slot?.parkingLotId || slot?.lotId;
      const floorId = slot?.floorId;
      const lotId = (serverId && lotByServerId.get(serverId.toLowerCase())) || (floorId && lotByFloorId.get(floorId));
      if (lotId) {
        if (floorId) lotByFloorId.set(floorId, lotId);
        pending.add(lotId);
      } else if (floorId) {
        pendingFloors.add(floorId);
      } else {
        refreshAll = true;
      }
      scheduleRefresh();
    });
    const unsubCap = SignalRService.onFloorCapacityChanged((floorId) => {
      pendingFloors.add(floorId);
      scheduleRefresh();
    });
    const unsubReconnect = SignalRService.onReconnected(() => {
      refreshAll = true;
      scheduleRefresh();
    });
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      unsubSlot();
      unsubCap();
      unsubReconnect();
    };
  }, []);

  const facilityInfoRef = useRef(facilityInfoMap);
  facilityInfoRef.current = facilityInfoMap;

  useEffect(() => {
    if (!hasOpenedSidebar) return;
    let disposed = false;
    const guidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const loadPrices = async () => {
      // Reuse GUIDs already fetched by facility-info so we avoid an extra /parking-lots request
      let matches: Array<readonly [string, string]> = PARKING_LOTS.flatMap((lot) => {
        const id = facilityInfoRef.current[lot.id]?.id;
        return id && guidRe.test(id) ? [[lot.id, id] as const] : [];
      });

      if (matches.length < PARKING_LOTS.length) {
        const res = await ParkingLotService.getParkingLots({ includeInactive: false });
        if (disposed) return;
        matches = PARKING_LOTS.flatMap((lot) => {
          const item = res?.items?.find((entry) =>
            entry.id === lot.id || entry.code === lot.routeId ||
            entry.code === FACILITY_CODES[lot.id as FacilityLotId] || entry.name === lot.name
          );
          return item ? [[lot.id, item.id] as const] : [];
        });
      }

      if (disposed) return;
      setApiLotIds(Object.fromEntries(matches));
      const results = await Promise.allSettled(matches.map(async ([id, serverId]) =>
        [id, await ParkingLotService.getCurrentPricing(serverId)] as const
      ));
      if (disposed) return;

      const next: Record<string, LotPricingPolicy> = {};
      for (const result of results) {
        if (result.status === 'fulfilled' && result.value[1]) next[result.value[0]] = result.value[1];
      }
      setPricingMap(next);
    };
    void loadPrices().catch((err) => console.warn('[FindParkingPage] Failed to load lot prices:', err));
    return () => { disposed = true; };
  }, [hasOpenedSidebar]);

  useEffect(() => {
    if (!hasOpenedSidebar) return;
    let disposed = false;
    if (typeof NavigationService.calculateEtaBatch === 'function') {
      void NavigationService.calculateEtaBatch(
        etaOriginLat,
        etaOriginLng,
        PARKING_LOTS.map((lot) => ({ id: lot.id, lat: lot.lat, lng: lot.lng })),
      ).then((next) => {
        if (!disposed) {
          setLoadedEta({ lat: etaOriginLat, lng: etaOriginLng, values: next });
        }
      });
    } else {
      void Promise.allSettled(PARKING_LOTS.map(async (lot) =>
        [lot.id, await NavigationService.calculateEta(etaOriginLat, etaOriginLng, lot.lat, lot.lng)] as const
      )).then((results) => {
        if (disposed) return;
        const next: LotEtaMap = {};
        for (const result of results) {
          if (result.status === 'fulfilled' && result.value[1]?.distanceText) next[result.value[0]] = result.value[1];
        }
        setLoadedEta({ lat: etaOriginLat, lng: etaOriginLng, values: next });
      });
    }
    return () => { disposed = true; };
  }, [hasOpenedSidebar, etaOriginLat, etaOriginLng]);

  // Lắng nghe phím ESC để đóng Lightbox modal xem ảnh
  useEffect(() => {
    if (!isImageModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsImageModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isImageModalOpen]);

  // Tổng hợp thông tin bãi xe chuẩn như tab Đặt chỗ
  const lotDetails = useMemo(() => {
    if (!selectedLot) return null;
    const isDiagonal =
      selectedLot.id === 'lot-diagonal' ||
      selectedLot.id === 'lot-outdoor-d' ||
      selectedLot.id?.includes('diagonal') ||
      selectedLot.name.toLowerCase().includes('ngoài trời d');

    const isOutdoor = !isDiagonal && (
      selectedLot.id === 'lot-outdoor' ||
      selectedLot.id?.includes('outdoor') ||
      selectedLot.name.toLowerCase().includes('ngoài trời')
    );

    const isUnderground =
      selectedLot.id === 'lot-underground' ||
      selectedLot.id?.includes('underground') ||
      selectedLot.name.toLowerCase().includes('ngầm');

    const linked = linkedLotData?.lot.id === selectedLot.id ? linkedLotData : null;
    const dbInfo = facilityInfoMap[selectedLot.id] ?? linked?.facility;
    const hasLiveCapacity = Boolean(dbInfo);

    const name = dbInfo?.name || selectedLot.name;
    const address = dbInfo?.address || selectedLot.address;
    const totalCapacity = dbInfo?.totalCapacity || selectedLot.totalSpots;
    const availableSlots = dbInfo ? dbInfo.availableSlots : null;
    const occupiedSlots = dbInfo ? dbInfo.occupiedSlots : null;
    const reservedSlots = dbInfo ? dbInfo.reservedSlots : null;
    const maintenanceSlots = dbInfo ? (dbInfo.maintenanceSlots ?? 0) + (dbInfo.unavailableSlots ?? 0) : null;
    const totalFloors = dbInfo?.totalFloors || linked?.lot.totalFloors || (isUnderground ? 2 : (isDiagonal || isOutdoor) ? 1 : 4);
    const width = dbInfo?.width || linked?.lot.width || (isDiagonal ? 116 : isUnderground ? 88 : isOutdoor ? 120 : 86);
    const depth = dbInfo?.depth || linked?.lot.depth || (isDiagonal ? 120 : isUnderground ? 49.2 : isOutdoor ? 60 : 42);
    const floorHeight = dbInfo?.floorHeight || linked?.lot.floorHeight || (isUnderground ? 3.6 : (isDiagonal || isOutdoor) ? 0 : 3.8);
    const imageUrl =
      dbInfo?.imageUrl || selectedLot.thumbnail || (isDiagonal ? '/lot-outdoor-d.jpg' : isUnderground ? '/lot-underground.jpg' : isOutdoor ? '/lot-outdoor-b.jpg' : '/parking_cctv.jpg');
    const rating = dbInfo?.rating ?? selectedLot.rating ?? (isOutdoor ? 4.8 : 4.9);
    const reviewCount = dbInfo?.reviewCount ?? selectedLot.reviewsCount ?? (isOutdoor ? 342 : 875);
    const pricing = pricingMap[selectedLot.id] ?? linked?.pricing;
    const basePrice = pricing ? `${pricing.firstBlockPrice.toLocaleString('vi-VN')} đ` : linked ? 'Chưa cập nhật' : (isDiagonal || isOutdoor) ? '25.000 đ' : '30.000 đ';
    const areaSubtext = linked ? linked.lot.address : isDiagonal
      ? 'Linh Chiểu, TP. Thủ Đức • 1 Võ Văn Ngân'
      : isOutdoor
      ? 'Nhiêu Lộc, TP. Hồ Chí Minh • 550 Cách Mạng Tháng Tám'
      : 'Diên Hồng, TP. Hồ Chí Minh • 332 Tô Hiến Thành';

    const cleanFloor = (n: string) => {
      const c = n.replace(/\s*\([^)]*\)/g, '').trim();
      return c.toLowerCase().includes('ground') || c === 'G' ? 'Tầng G' : c;
    };
    const floors: ParkingFloorSummaryDto[] =
      dbInfo?.floors && dbInfo.floors.length > 0
        ? dbInfo.floors.map((f) => ({ ...f, name: cleanFloor(f.name) }))
        : [];

    const availPercent = availableSlots !== null && totalCapacity > 0 ? Math.round((availableSlots / totalCapacity) * 100) : 0;
    const occPercent = occupiedSlots !== null && totalCapacity > 0 ? Math.round((occupiedSlots / totalCapacity) * 100) : 0;
    const resPercent = reservedSlots !== null && totalCapacity > 0 ? Math.round((reservedSlots / totalCapacity) * 100) : 0;
    const maintPercent = maintenanceSlots !== null && totalCapacity > 0 ? Math.round((maintenanceSlots / totalCapacity) * 100) : 0;

    const eta = etaMap[selectedLot.id];
    const distanceText = eta?.distanceText || selectedLot.distance;
    const durationText = eta?.durationText;
    const lat = selectedLot.lat;
    const lng = selectedLot.lng;

    return {
      hasLiveCapacity,
      name,
      address,
      areaSubtext,
      lat,
      lng,
      distanceText,
      durationText,
      totalCapacity,
      availableSlots,
      occupiedSlots,
      reservedSlots,
      maintenanceSlots,
      totalFloors,
      width,
      depth,
      floorHeight,
      imageUrl,
      rating,
      reviewCount,
      basePrice,
      firstBlockMinutes: pricing?.firstBlockMinutes ?? 90,
      isOutdoor,
      floors,
      availPercent,
      occPercent,
      resPercent,
      maintPercent,
    };
  }, [selectedLot, facilityInfoMap, pricingMap, etaMap, linkedLotData]);

  // Navi's "Bảng giá" chip asks about the lot shown in the detail panel
  const setActiveLot = useParkingLotStore((st) => st.setActiveLot);
  const setRememberedLotPath = useParkingLotStore((st) => st.setRememberedLotPath);
  useEffect(() => {
    setRememberedLotPath(null);
  }, [setRememberedLotPath]);
  useEffect(() => {
    setActiveLot(selectedLot && lotDetails ? { id: selectedLot.id, name: lotDetails.name } : null);
  }, [selectedLot, lotDetails, setActiveLot]);
  useEffect(() => () => setActiveLot(null), [setActiveLot]);

  // Instant Search Results (matches name, address, district, tags)
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return syncedLots.filter((lot) => {
      return (
        lot.name.toLowerCase().includes(q) ||
        lot.address.toLowerCase().includes(q) ||
        lot.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, syncedLots]);

  // Filtered & Sorted Lots for List Tab
  const displayedLots = useMemo(() => {
    let result = [...syncedLots];

    // Filter by text search
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(
        (lot) =>
          lot.name.toLowerCase().includes(q) ||
          lot.address.toLowerCase().includes(q) ||
          lot.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    // Filter by category chip
    if (activeFilter === 'open') {
      result = result.filter((l) => l.isOpen);
    } else if (activeFilter === 'available') {
      result = result.filter((l) => l.availableSpots > 0);
    } else if (activeFilter === 'canopy') {
      result = result.filter((l) => l.hasCanopy);
    } else if (activeFilter === 'ev') {
      result = result.filter((l) => l.hasEV);
    } else if (activeFilter === 'indoor') {
      result = result.filter((l) => l.isIndoor);
    }

    // Filter by selected tags (checkbox multi-select)
    if (selectedTags.length > 0) {
      result = result.filter((lot) => {
        return selectedTags.every((st) => {
          if (st === 'available') return lot.availableSpots > 0;
          if (st === 'indoor' || st === 'Bãi trong nhà') return lot.isIndoor || lot.tags?.some((t) => t.toLowerCase() === 'bãi trong nhà');
          if (st === 'open_hours') return lot.isOpen;
          if (st === 'Có sạc EV') return lot.hasEV || lot.tags?.some((t) => t.toLowerCase().includes('sạc ev'));
          if (st === 'Có mái che') return lot.hasCanopy || lot.tags?.some((t) => t.toLowerCase().includes('mái che'));
          return lot.tags?.some((t) => t.toLowerCase() === st.toLowerCase());
        });
      });
    }

    // Filter by Haversine radius (e.g. 5km = 5000m, 10km = 10000m)
    if (selectedRadius !== null && selectedRadius > 0) {
      result = result.filter((lot) => {
        const d = (lot as any).haversineMeters ?? lot.distanceMeters;
        return d <= selectedRadius;
      });
    }

    // Filter by Hourly Price (US-3.2: Dual-Range Slider)
    if (minPrice > PRICE_MIN || maxPrice < PRICE_MAX) {
      result = result.filter((lot) => {
        const p = lot.hourlyPrice ?? 0;
        return p >= minPrice && p <= maxPrice;
      });
    }

    // Sort with ascending and descending support
    result.sort((a, b) => {
      let diff = 0;
      if (sortBy === 'distance') {
        diff = a.distanceMeters - b.distanceMeters;
        return sortOrder === 'asc' ? diff : -diff;
      }
      if (sortBy === 'price') {
        const priceA = a.hourlyPrice ?? 0;
        const priceB = b.hourlyPrice ?? 0;
        diff = priceA - priceB;
        return sortOrder === 'asc' ? diff : -diff;
      }
      if (sortBy === 'available') {
        // Mặc định nhiều chỗ trống trước (desc), khi click đảo chiều (asc: ít chỗ trống trước)
        diff = b.availableSpots - a.availableSpots;
        return sortOrder === 'desc' ? diff : -diff;
      }
      if (sortBy === 'rating') {
        // Mặc định sao cao trước (desc), khi click đảo chiều (asc: sao thấp trước)
        diff = b.rating - a.rating;
        return sortOrder === 'desc' ? diff : -diff;
      }
      return 0;
    });

    return result;
  }, [syncedLots, searchQuery, activeFilter, selectedTags, selectedRadius, minPrice, maxPrice, sortBy, sortOrder]);

  // Handle Double-click on lot: Go straight to detailed 3D/2D visualizer
  const handleDoubleClickLot = useCallback(
    (lot: ParkingLotSummary) => {
      navigate(`/lots/${lot.routeId}`);
    },
    [navigate]
  );

  // Close Detail tab with slide-out animation to the left
  const handleCloseDetail = useCallback(() => {
    setIsDetailExiting(true);
    setSelectedLotId(null);
    if (exitTimeoutRef.current) clearTimeout(exitTimeoutRef.current);
    exitTimeoutRef.current = setTimeout(() => {
      setIsDetailOpen(false);
      setIsDetailExiting(false);
    }, 300);
  }, []);

  // Dịch chuyển tâm bản đồ sang mảng bên phải để tránh bị modal thông tin bên trái che mất point
  const flyToCoordsWithOffset = useCallback(
    (lat: number, lng: number, zoom = 16, openDetail?: boolean) => {
      if (!mapInstanceRef.current || !lat || !lng) return;
      const map = mapInstanceRef.current;
      const targetZoom = zoom;
      const L = (window as any).L;
      const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const options = { animate, duration: 0.45 };

      const hasDetail = openDetail !== undefined ? openDetail : (isDetailOpen && !isDetailExiting);

      // Chiều rộng mảng panel bên trái trên desktop (Panel 1: ~380px + margin + Panel 2: ~420px ≈ 820px)
      // Nếu màn hình desktop (>= 1024px), dịch tâm sang trái để point nằm chính giữa khoảng trống bên phải
      let offsetX = 0;
      let offsetY = 0;
      if (typeof window !== 'undefined') {
        if (window.innerWidth >= 1024) {
          const leftPanelsWidth = hasDetail ? 820 : 400;
          offsetX = leftPanelsWidth / 2;
        } else if (hasDetail) {
          // Mobile: Khi hiển thị bãi xe chiếm 50% ở nửa dưới màn hình,
          // dịch tâm bản đồ xuống (offsetY > 0) để vị trí bãi xe hiển thị chính giữa nửa trên của màn hình
          offsetY = window.innerHeight * 0.22;
        }
      }

      if (L && map.project && map.unproject) {
        const targetPoint = map.project([lat, lng], targetZoom);
        const offsetPoint = L.point(targetPoint.x - offsetX, targetPoint.y + offsetY);
        const targetLatLng = map.unproject(offsetPoint, targetZoom);
        map.flyTo(targetLatLng, targetZoom, options);
      } else {
        map.flyTo([lat, lng], targetZoom, options);
      }
    },
    [isDetailOpen, isDetailExiting]
  );

  const flyToLotWithOffset = useCallback(
    (lot: ParkingLotSummary, openDetail = true) => {
      if (!lot.lat || !lot.lng) return;
      flyToCoordsWithOffset(lot.lat, lot.lng, 16, openDetail);
    },
    [flyToCoordsWithOffset]
  );

  // Handle Single-click on lot: Selects lot, flies map with offset, and opens adjacent Detail tab
  const handleSelectLot = useCallback((lot: ParkingLotSummary, openDetail = true) => {
    setSelectedLotId(lot.id);
    if (openDetail) {
      if (exitTimeoutRef.current) clearTimeout(exitTimeoutRef.current);
      setIsDetailExiting(false);
      setIsDetailOpen(true);
      openSidebar();
    }
    flyToLotWithOffset(lot, openDetail);
  }, [flyToLotWithOffset, openSidebar]);

  const linkedSelection = useRef<{ key: string; centered: boolean } | null>(null);
  useEffect(() => {
    if (!urlLotId) {
      linkedSelection.current = null;
      return;
    }
    const id = configuredLot?.id ?? linkedLotData?.lot.id;
    const lot = syncedLots.find(item => item.id === id);
    if (!lot) return;

    const key = `${urlLotId}:${lot.id}`;
    const current = linkedSelection.current;
    if (current?.key !== key) {
      linkedSelection.current = { key, centered: isMapReady };
      handleSelectLot(lot);
    } else if (!current.centered && isMapReady && selectedLotId === lot.id) {
      current.centered = true;
      flyToLotWithOffset(lot);
    }
  }, [urlLotId, configuredLot, linkedLotData, syncedLots, isMapReady, selectedLotId, handleSelectLot, flyToLotWithOffset]);

  // Tự động định vị đến bãi đỗ xe phù hợp đầu tiên khi tìm kiếm từ Landing Page sang
  const hasAutoCenteredUrlQueryRef = useRef(false);
  useEffect(() => {
    if (!urlLotId && !hasAutoCenteredUrlQueryRef.current && urlQuery && displayedLots.length > 0 && mapInstanceRef.current && isMapReady) {
      hasAutoCenteredUrlQueryRef.current = true;
      const first = displayedLots[0];
      flyToLotWithOffset(first, false);
    }
  }, [urlLotId, urlQuery, displayedLots, isMapReady, flyToLotWithOffset]);

  // ── Leaflet Dynamic Loader & Real Map Initialization ──────────────────────
  useEffect(() => {
    let isCancelled = false;
    let rafId = 0;
    let idleId = 0;
    let timeoutId = 0;

    // In non-browser / test environments (e.g. jsdom), skip Leaflet injection
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    ensurePreconnect('https://unpkg.com');
    if (GOONG_MAPTILES_KEY) {
      ensurePreconnect('https://tiles.goong.io');
    }

    const loadLeafletAssets = async () => {
      const mapWindow = window as any;
      loadMapStylesheet(LEAFLET_CSS_URL);
      const leafletReady = mapWindow.L ? Promise.resolve() : loadMapScript(LEAFLET_JS_URL);

      if (GOONG_MAPTILES_KEY) {
        loadMapStylesheet(MAPLIBRE_CSS_URL);
        const mapLibreReady = mapWindow.maplibregl ? Promise.resolve() : loadMapScript(MAPLIBRE_JS_URL);
        const results = await Promise.allSettled([leafletReady, mapLibreReady]);
        if (results[0].status === 'rejected') throw results[0].reason;

        if (!isCancelled && results[1].status === 'fulfilled' && !mapWindow.L?.maplibreGL) {
          await loadMapScript(MAPLIBRE_LEAFLET_URL).catch((error: unknown) => {
            console.warn('[FindParkingPage] MapLibre plugin unavailable:', error);
          });
        }
      } else {
        await leafletReady;
      }

      if (isCancelled || !mapContainerRef.current) return;

      const L = (window as any).L;
      if (!L) return;

      // Initialize map instance centered between Lot A (Tô Hiến Thành) and Lot B (Cách Mạng Tháng Tám)
      if (!mapInstanceRef.current) {
        const map = L.map(mapContainerRef.current, {
          center: [10.7791, 106.6652],
          zoom: 14,
          zoomControl: false,
          attributionControl: false,
        });
        mapInstanceRef.current = map;

        tileLayerRef.current = addMapLayer(L, map, theme);

        setIsMapReady(true);
      }
    };

    const startMapInit = () => {
      if (isCancelled) return;
      loadLeafletAssets().catch((err) => {
        if (!isCancelled) setIsMapUnavailable(true);
        console.warn('[FindParkingPage] Could not initialize Leaflet:', err);
      });
    };

    // Yield first paint so search shell & facility batch API aren't blocked by map script/style downloads
    rafId = window.requestAnimationFrame(() => {
      if (isCancelled) return;
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof win.requestIdleCallback === 'function') {
        idleId = win.requestIdleCallback(startMapInit, { timeout: 120 });
      } else {
        timeoutId = window.setTimeout(startMapInit, 0);
      }
    });

    return () => {
      isCancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      const win = window as Window & { cancelIdleCallback?: (id: number) => void };
      if (idleId && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (timeoutId) window.clearTimeout(timeoutId);
      if (vehicleMarkerRef.current) {
        vehicleMarkerRef.current.remove();
        vehicleMarkerRef.current = null;
      }
      if (radiusCircleRef.current) {
        radiusCircleRef.current.remove();
        radiusCircleRef.current = null;
      }
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      markersRef.current.clear();
    };
  }, []);

  // Update Tile Layer when Theme toggles
  useEffect(() => {
    if (!mapInstanceRef.current || !tileLayerRef.current) return;
    const L = (window as any).L;
    if (!L) return;

    mapInstanceRef.current.removeLayer(tileLayerRef.current);
    tileLayerRef.current = addMapLayer(L, mapInstanceRef.current, theme);
  }, [theme]);

  // Leaflet listeners keep their identity while React supplies the latest lot data and actions.
  const markerActions = useRef({ syncedLots, handleSelectLot, handleDoubleClickLot });
  useEffect(() => {
    markerActions.current = { syncedLots, handleSelectLot, handleDoubleClickLot };
  }, [syncedLots, handleSelectLot, handleDoubleClickLot]);

  // Update the appearance of changed markers in place.

  useEffect(() => {
    if (!mapInstanceRef.current || !isMapReady) return;
    const L = (window as any).L;
    if (!L) return;

    for (const [id, entry] of markersRef.current) {
      if (syncedLots.some((lot) => lot.id === id)) continue;
      entry.marker.remove();
      markersRef.current.delete(id);
    }

    syncedLots.forEach((lot) => {
      const isSelected = isDetailOpen && !isDetailExiting && lot.id === selectedLotId;
      const isFull = getLotAvailabilityStatus(lot) === 'full';
      const appearance = JSON.stringify([lot.name, theme, isSelected, isFull]);
      const existing = markersRef.current.get(lot.id);
      if (existing?.appearance === appearance) return;

      const lotName = lot.name.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

      // Màu trạng thái: Hết chỗ màu đỏ, Còn chỗ màu xanh
      const statusColor = isFull ? '#ef4444' : (theme === 'dark' ? '#10b981' : '#00875a');

      const bgBadge = isFull
        ? (isSelected ? '#ef4444' : (theme === 'dark' ? '#1e293b' : '#ffffff'))
        : (isSelected ? statusColor : (theme === 'dark' ? '#1e293b' : '#ffffff'));

      const textBadge = isFull
        ? (isSelected ? '#ffffff' : (theme === 'dark' ? '#f87171' : '#dc2626'))
        : (isSelected ? '#ffffff' : (theme === 'dark' ? '#f8fafc' : '#0f172a'));

      const borderBadge = isFull
        ? (isSelected ? '#ffffff' : '#ef4444')
        : (isSelected ? statusColor : (theme === 'dark' ? '#334155' : '#cbd5e1'));



      const selectedRing = isSelected
        ? (isFull
          ? '0 0 0 3px rgba(239, 68, 68, 0.45), 0 4px 12px rgba(239, 68, 68, 0.35)'
          : '0 0 0 3px rgba(16, 185, 129, 0.45), 0 4px 12px rgba(0, 0, 0, 0.25)')
        : '0 3px 8px rgba(0, 0, 0, 0.18)';

      const badgeHtml = `
        <div class="custom-map-pin ${isSelected ? 'is-selected' : ''} ${isFull ? 'is-full' : 'is-available'}"
             data-testid="map-pin-${lot.id}"
             data-lot-id="${lot.id}"
             data-status="${isFull ? 'full' : 'available'}"
             style="
          font-family: 'Be Vietnam Pro', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          display: inline-flex;
          flex-direction: column;
          align-items: center;
          cursor: pointer;
          transform: translate(-50%, -100%);
          filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.22));
        ">
          <!-- Chỉ hiển thị tên bãi đỗ trên bản đồ -->
          <div style="
            font-family: 'Be Vietnam Pro', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            display: flex;
            align-items: center;
            padding: 6px 12px;
            background: ${bgBadge};
            color: ${textBadge};
            border: 2px solid ${borderBadge};
            border-radius: 9999px;
            font-size: 13px;
            font-weight: 700;
            white-space: nowrap;
            box-shadow: ${selectedRing};
            transition: all 0.2s ease;
          ">
            <span>${lotName}</span>
          </div>

          <!-- Custom Pointer xanh lá cho bãi xe (hoặc đỏ nếu hết chỗ) -->
          <div style="
            position: relative;
            width: 26px;
            height: 36px;
            display: flex;
            align-items: center;
            justify-content: center;
            margin-top: 1px;
          ">
            <svg width="26" height="36" viewBox="0 0 26 36" fill="none" xmlns="http://www.w3.org/2000/svg" style="
              filter: drop-shadow(0 3px 6px ${isFull ? 'rgba(225, 29, 72, 0.4)' : 'rgba(16, 185, 129, 0.4)'}) drop-shadow(0 1px 3px rgba(0, 0, 0, 0.2));
              transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
            ">
              <defs>
                <linearGradient id="lotPointerGrad-${lot.id}" x1="2" y1="1" x2="24" y2="35" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="${isFull ? '#FF4D6D' : '#34D399'}"/>
                  <stop offset="50%" stop-color="${isFull ? '#E11D48' : '#10B981'}"/>
                  <stop offset="100%" stop-color="${isFull ? '#9F1239' : '#047857'}"/>
                </linearGradient>
                <linearGradient id="lotGlassGlow-${lot.id}" x1="13" y1="1" x2="13" y2="15" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.5"/>
                  <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
                </linearGradient>
              </defs>

              <!-- Thân Pointer giọt nước -->
              <path d="M13 35C12.4 35 1.5 22.8 1.5 12.8C1.5 6.3 6.6 1 13 1C19.4 1 24.5 6.3 24.5 12.8C24.5 22.8 13.6 35 13 35Z"
                    fill="url(#lotPointerGrad-${lot.id})"
                    stroke="#FFFFFF"
                    stroke-width="1.8"
                    stroke-linejoin="round"/>

              <!-- Mảng bóng gương phản quang -->
              <path d="M3.8 12.5C3.8 7.5 7.8 3.5 13 3.5C18.2 3.5 22.2 7.5 22.2 12.5C22.2 13.4 22 14.2 21.7 15C20.5 10 16.8 6.5 13 6.5C9.2 6.5 5.5 10 4.3 15C4 14.2 3.8 13.4 3.8 12.5Z"
                    fill="url(#lotGlassGlow-${lot.id})"/>

              <!-- Vòng đĩa trắng làm nổi bật tâm -->
              <circle cx="13" cy="12.8" r="6.2" fill="#FFFFFF"/>

              <!-- Lõi định vị xanh lá (hoặc đỏ nếu hết chỗ) -->
              <circle cx="13" cy="12.8" r="3.8" fill="${isFull ? '#E11D48' : '#10B981'}"/>
              <circle cx="13" cy="12.8" r="1.5" fill="#FFFFFF"/>
            </svg>

            <!-- Bóng tiếp xúc mặt đất dưới mũi nhọn -->
            <div style="
              position: absolute;
              bottom: -2px;
              left: 50%;
              transform: translateX(-50%);
              width: 10px;
              height: 3px;
              background: rgba(15, 23, 42, 0.32);
              border-radius: 50%;
              filter: blur(1px);
              pointer-events: none;
            "></div>
          </div>
        </div>
      `;

      const customIcon = L.divIcon({
        className: 'leaflet-custom-marker',
        html: badgeHtml,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      if (existing) {
        existing.marker.setIcon(customIcon);
        existing.appearance = appearance;
        return;
      }

      const marker = L.marker([lot.lat, lot.lng], { icon: customIcon }).addTo(mapInstanceRef.current);
      marker.on('click', () => {
        const actions = markerActions.current;
        const currentLot = actions.syncedLots.find((item) => item.id === lot.id);
        if (currentLot) actions.handleSelectLot(currentLot, true);
      });
      marker.on('dblclick', () => {
        const actions = markerActions.current;
        const currentLot = actions.syncedLots.find((item) => item.id === lot.id);
        if (currentLot) actions.handleDoubleClickLot(currentLot);
      });
      markersRef.current.set(lot.id, { marker, appearance });
    });
  }, [isMapReady, syncedLots, selectedLotId, isDetailOpen, isDetailExiting, theme, getLotAvailabilityStatus]);

  // Cập nhật marker vị trí xe / người dùng trên bản đồ Leaflet
  useEffect(() => {
    if (!mapInstanceRef.current || !isMapReady) return;
    const L = (window as any).L;
    if (!L) return;

    if (!userLocation) {
      if (vehicleMarkerRef.current) {
        vehicleMarkerRef.current.remove();
        vehicleMarkerRef.current = null;
      }
      return;
    }

    const createPopupContent = (lat: number, lng: number) => `
      <div style="
        font-family: 'Be Vietnam Pro', system-ui, -apple-system, sans-serif;
        font-size: 12px;
        font-weight: 600;
        color: #0f172a;
        white-space: nowrap;
        padding: 3px 6px;
        display: flex;
        align-items: center;
        gap: 6px;
      ">
        <span style="display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #e11d48;"></span>
        <span style="color: #64748b; font-weight: 500;">Tọa độ:</span>
        <span style="font-weight: 700; color: #0f172a;">${lat.toFixed(5)}, ${lng.toFixed(5)}</span>
      </div>
    `;

    const vehicleHtml = `
      <div class="custom-vehicle-pointer-wrap" data-testid="vehicle-marker" style="
        position: relative;
        width: 26px;
        height: 36px;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        user-select: none;
      ">
        <!-- Pointer gọn gàng: giọt nước hiện đại với viền trắng -->
        <svg width="26" height="36" viewBox="0 0 26 36" fill="none" xmlns="http://www.w3.org/2000/svg" style="
          filter: drop-shadow(0 3px 6px rgba(225, 29, 72, 0.35)) drop-shadow(0 1px 3px rgba(0, 0, 0, 0.2));
          transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
        ">
          <defs>
            <linearGradient id="spaceinPointerGrad" x1="2" y1="1" x2="24" y2="35" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#FF4D6D"/>
              <stop offset="50%" stop-color="#E11D48"/>
              <stop offset="100%" stop-color="#9F1239"/>
            </linearGradient>
            <linearGradient id="spaceinGlassGlow" x1="13" y1="1" x2="13" y2="15" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.5"/>
              <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
            </linearGradient>
          </defs>

          <!-- Thân Pointer giọt nước -->
          <path d="M13 35C12.4 35 1.5 22.8 1.5 12.8C1.5 6.3 6.6 1 13 1C19.4 1 24.5 6.3 24.5 12.8C24.5 22.8 13.6 35 13 35Z"
                fill="url(#spaceinPointerGrad)"
                stroke="#FFFFFF"
                stroke-width="1.8"
                stroke-linejoin="round"/>

          <!-- Mảng bóng gương phản quang -->
          <path d="M3.8 12.5C3.8 7.5 7.8 3.5 13 3.5C18.2 3.5 22.2 7.5 22.2 12.5C22.2 13.4 22 14.2 21.7 15C20.5 10 16.8 6.5 13 6.5C9.2 6.5 5.5 10 4.3 15C4 14.2 3.8 13.4 3.8 12.5Z"
                fill="url(#spaceinGlassGlow)"/>

          <!-- Vòng đĩa trắng làm nổi bật tâm -->
          <circle cx="13" cy="12.8" r="6.2" fill="#FFFFFF"/>

          <!-- Lõi định vị GPS đỏ hồng với tâm trắng -->
          <circle cx="13" cy="12.8" r="3.8" fill="#E11D48"/>
          <circle cx="13" cy="12.8" r="1.5" fill="#FFFFFF"/>
        </svg>

        <!-- Bóng tiếp xúc mặt đất dưới mũi nhọn -->
        <div style="
          position: absolute;
          bottom: -2px;
          left: 50%;
          transform: translateX(-50%);
          width: 10px;
          height: 3px;
          background: rgba(15, 23, 42, 0.32);
          border-radius: 50%;
          filter: blur(1px);
          pointer-events: none;
        "></div>
      </div>
    `;

    const vehicleIcon = L.divIcon({
      className: 'leaflet-vehicle-pointer',
      html: vehicleHtml,
      iconSize: [26, 36],
      iconAnchor: [13, 36],
      popupAnchor: [0, -38],
    });

    const popupHtml = createPopupContent(userLocation.lat, userLocation.lng);

    if (vehicleMarkerRef.current) {
      vehicleMarkerRef.current.setLatLng([userLocation.lat, userLocation.lng]);
      vehicleMarkerRef.current.setIcon(vehicleIcon);
      vehicleMarkerRef.current.setPopupContent(popupHtml);
    } else {
      const marker = L.marker([userLocation.lat, userLocation.lng], {
        icon: vehicleIcon,
        zIndexOffset: 1000,
      }).addTo(mapInstanceRef.current);

      marker.bindPopup(popupHtml, {
        closeButton: true,
        autoClose: true,
      });

      vehicleMarkerRef.current = marker;
    }
  }, [isMapReady, userLocation]);

  // Hiển thị vòng tròn bán kính tìm kiếm (Haversine 5km/10km) quanh vị trí người dùng
  useEffect(() => {
    if (!isMapReady || !mapInstanceRef.current) return;
    const L = (window as any).L;
    if (!L) return;

    const loc = userLocation;

    if (selectedRadius && loc) {
      const radiusKm = selectedRadius >= 1000 ? `${selectedRadius / 1000} km` : `${selectedRadius} m`;
      const popupContent = `
        <div style="font-family: inherit; font-size: 13px; line-height: 1.4; padding: 4px;">
          <strong style="color: #0284c7; display: flex; align-items: center; gap: 4px;">
            <span>🎯</span> Bán kính quét: ${radiusKm}
          </strong>
          <div style="color: #64748b; font-size: 11px; margin-top: 4px;">
            Khoảng cách Haversine tính từ vị trí xe của bạn
          </div>
        </div>
      `;

      if (radiusCircleRef.current) {
        radiusCircleRef.current.setLatLng([loc.lat, loc.lng]);
        radiusCircleRef.current.setRadius(selectedRadius);
        radiusCircleRef.current.setPopupContent(popupContent);
      } else {
        const circle = L.circle([loc.lat, loc.lng], {
          radius: selectedRadius,
          color: '#0284c7',
          weight: 2,
          dashArray: '6, 8',
          fillColor: '#38bdf8',
          fillOpacity: 0.08,
        }).addTo(mapInstanceRef.current);

        circle.bindPopup(popupContent);
        radiusCircleRef.current = circle;
      }
    } else {
      if (radiusCircleRef.current) {
        radiusCircleRef.current.remove();
        radiusCircleRef.current = null;
      }
    }
  }, [isMapReady, userLocation, selectedRadius]);

  // Bay tới vị trí xe của người dùng và cập nhật toạ độ GPS mới nhất (hiển thị chính giữa vùng bản đồ)
  const handleLocateVehicle = async () => {
    setShowLocationErrorToast(false);
    let loc = userLocation;
    if (!loc) {
      loc = await locateVehicle({ enableHighAccuracy: true });
    }

    if (loc && mapInstanceRef.current) {
      flyToCoordsWithOffset(loc.lat, loc.lng, 17.5);
      // Chỉ hiện thông tin tọa độ khi người dùng nhấn vào pointer
    } else {
      setShowLocationErrorToast(true);
    }
  };

  // Recenter map on user or selected lot (hiển thị chính giữa vùng bản đồ)

  const handleZoomIn = () => {
    if (mapInstanceRef.current) mapInstanceRef.current.zoomIn();
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) mapInstanceRef.current.zoomOut();
  };

  return (
    <div className="w-full h-screen supports-[height:100dvh]:h-[100dvh] flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] overflow-hidden select-none transition-colors relative">
      {/* 1. Global Navigation Header */}
      <LotDetailHeader activeTab="find" />
      <PendingBookingBanner variant="strip" />

      {/* 2. Main Workspace: Fullscreen Real Map with Floating Glassmorphic Panels */}
      <div className="flex-1 w-full h-full relative overflow-hidden">
        {/* Real Leaflet Map Container */}
        <div
          ref={mapContainerRef}
          className="w-full h-full absolute inset-0 z-0 bg-[var(--bg-page)]"
          style={{ minHeight: '100%', width: '100%' }}
        />

        {/* Fallback interactive visual ground when Leaflet is loading / offline */}
        {!isMapReady && (
          <div className="w-full h-full absolute inset-0 z-0 flex flex-col items-center justify-center gap-3 bg-[var(--bg-page)] text-[var(--text-muted)] pointer-events-none">
            <div className="flex items-center gap-3">
              {!isMapUnavailable && (
                <div className="size-5 border-2 border-[var(--primary)] border-t-transparent rounded-full animate-spin" />
              )}
              <span role="status" className="text-sm font-medium">
                {isMapUnavailable ? 'Bản đồ tạm thời không khả dụng' : 'Đang tải bản đồ thời gian thực...'}
              </span>
            </div>
            {isMapUnavailable && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="pointer-events-auto min-h-10 px-4 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-main)] cursor-pointer transition-colors"
              >
                Thử tải lại
              </button>
            )}
          </div>
        )}

        {/* ── CSS Keyframes for slide-in from left & slide-out to left ──────── */}
        <style>{`
          @keyframes drawerSlideOut {
            0% {
              transform: translateX(-100%);
            }
            100% {
              transform: translateX(0);
            }
          }
          @keyframes drawerSlideIn {
            0% {
              transform: translateX(0);
            }
            100% {
              transform: translateX(-100%);
            }
          }
          @keyframes drawerExpand {
            0% {
              max-width: 0px;
              margin-left: 0px;
            }
            100% {
              max-width: 420px;
              margin-left: 12px;
            }
          }
          @keyframes drawerCollapse {
            0% {
              max-width: 420px;
              margin-left: 12px;
            }
            100% {
              max-width: 0px;
              margin-left: 0px;
            }
          }
          @keyframes mobileDrawerSlideUp {
            0% {
              transform: translateY(100%);
            }
            100% {
              transform: translateY(0);
            }
          }
          @keyframes mobileDrawerSlideDown {
            0% {
              transform: translateY(0);
            }
            100% {
              transform: translateY(100%);
            }
          }
          @media (min-width: 768px) {
            .animate-drawer-open-wrapper {
              animation: drawerExpand 0.3s cubic-bezier(0.25, 1, 0.5, 1) forwards;
            }
            .animate-drawer-close-wrapper {
              animation: drawerCollapse 0.3s cubic-bezier(0.25, 1, 0.5, 1) forwards;
            }
            .animate-drawer-open-card {
              animation: drawerSlideOut 0.3s cubic-bezier(0.25, 1, 0.5, 1) forwards;
            }
            .animate-drawer-close-card {
              animation: drawerSlideIn 0.3s cubic-bezier(0.25, 1, 0.5, 1) forwards;
            }
          }
          @media (max-width: 767px) {
            .animate-drawer-open-wrapper,
            .animate-drawer-close-wrapper {
              width: 100% !important;
              max-width: 100% !important;
              margin-left: 0 !important;
              margin-right: 0 !important;
            }
            .animate-drawer-open-card {
              animation: mobileDrawerSlideUp 0.3s cubic-bezier(0.25, 1, 0.5, 1) forwards;
              width: 100% !important;
              max-width: 100% !important;
              margin-left: 0 !important;
              margin-right: 0 !important;
            }
            .animate-drawer-close-card {
              animation: mobileDrawerSlideDown 0.3s cubic-bezier(0.25, 1, 0.5, 1) forwards;
              width: 100% !important;
              max-width: 100% !important;
              margin-left: 0 !important;
              margin-right: 0 !important;
            }
          }
          @keyframes vehicleRadarPulse {
            0% {
              transform: scale(0.6);
              opacity: 0.9;
            }
            100% {
              transform: scale(2.2);
              opacity: 0;
            }
          }
        `}</style>

        {/* Top-Left Toggle Search Button (Chỉ hiển thị icon trong khung tròn, giống nhau trên cả mobile lẫn web) */}
        {!isSidebarOpen && !isDetailOpen && (
          <div className="absolute top-3.5 left-3.5 md:top-4 md:left-4 z-30 pointer-events-auto">
            <button
              type="button"
              data-testid="btn-toggle-search-mobile"
              onClick={openSidebar}
              className="size-11 rounded-full border shadow-xl backdrop-blur-md transition-all active:scale-95 hover:scale-105 cursor-pointer flex items-center justify-center bg-[var(--bg-surface)]/95 text-[var(--primary)] border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
              title="Tìm kiếm bãi xe"
              aria-label="Tìm kiếm bãi xe"
            >
              <Search size={18} />
            </button>
          </div>
        )}

        {/* ── 3. FLOATING SIDEBAR (Dual Side-by-Side: Search/List + Adjacent Detail Tab) ── */}
        <div
          className={`absolute z-20 flex flex-row items-stretch transition-all duration-300 pointer-events-none ${isDetailOpen && selectedLot
              ? 'bottom-15 left-0 right-0 w-full top-auto h-[56dvh] sm:h-[58dvh] md:w-auto md:top-4 md:bottom-20 lg:bottom-4 md:left-4 md:right-auto md:h-auto'
              : 'top-0 bottom-15 left-0 right-0 w-full md:w-auto md:top-4 md:bottom-20 lg:bottom-4 md:left-4 md:right-auto'
            } ${isSidebarOpen ? 'translate-x-0 opacity-100' : '-translate-x-full opacity-0'}`}
        >
          {/* PANEL 1: SEARCH & LOTS FLAT LIST */}
          <div className={`w-full md:w-[370px] lg:w-[340px] xl:w-[380px] shrink-0 bg-[var(--bg-surface)] border-y border-[var(--border-main)] md:border rounded-none md:rounded-2xl shadow-xl flex-col h-full pointer-events-auto overflow-hidden relative z-10 ${isDetailOpen ? "hidden lg:flex" : "flex"}`}>

            {/* Top Search & Filter Bar */}
            <div className="p-3.5 border-b border-[var(--border-main)] bg-[var(--bg-surface)] flex flex-col gap-2.5 relative z-30">
              {/* Row 1: Search Input + Pinned Filter Popover Trigger */}
              <div className="flex items-center gap-2">
                <div className="flex-1 relative flex items-center min-w-0">
                  <div className="absolute left-3 text-[var(--primary)] pointer-events-none flex items-center">
                    <MapPin className="size-4" />
                  </div>
                  <input
                    id="parking-search-input"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onFocus={() => setIsSearchFocused(true)}
                    placeholder="Tìm bãi xe gần bạn"
                    className="w-full pl-9 pr-8 py-2 bg-[var(--bg-surface-2)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] text-sm font-medium border border-[var(--border-main)] rounded-xl focus:outline-none focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)] transition-all"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-1 min-h-9 min-w-9 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                      aria-label="Xóa tìm kiếm"
                    >
                      <X className="size-3.5" />
                    </button>
                  ) : (
                    <div className="absolute right-2.5 text-[var(--text-muted)] pointer-events-none">
                      <Search className="size-3.5" />
                    </div>
                  )}
                </div>

                {/* Nút "Bộ lọc" Popover cố định bên phải ô tìm kiếm (ngoài vùng overflow-x-auto để không bị cắt) */}
                <div className="relative shrink-0" ref={filterDropdownRef}>
                  <button
                    type="button"
                    aria-haspopup="true"
                    aria-expanded={isFilterDropdownOpen}
                    onClick={() => setIsFilterDropdownOpen((prev) => !prev)}
                    className={`min-h-10 px-3 text-xs font-medium whitespace-nowrap transition-all border rounded-xl cursor-pointer flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-accent)] ${activeFilterCount > 0 || isFilterDropdownOpen
                      ? activeFilterChip
                      : inactiveFilterChip
                      }`}
                    title="Các bộ lọc bổ sung"
                  >
                    <SlidersHorizontal className="size-3.5 shrink-0" />
                    {activeFilterCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-[var(--on-primary)] text-[var(--primary)] leading-tight">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>

                  {/* Menu popover dropdown neo bên phải, hiển thị trọn vẹn trong Panel 1 */}
                  {isFilterDropdownOpen && (
                    <div className="absolute right-0 top-full mt-2 w-64 max-h-[70dvh] overflow-y-auto bg-[var(--bg-dropdown,var(--bg-surface))] border border-[var(--border-main)] rounded-xl shadow-2xl z-50 p-3 text-xs text-[var(--text-main)]">
                      <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--border-main)]">
                        <span className="text-xs font-bold text-[var(--text-main)]">
                          Bộ lọc bổ sung
                        </span>
                        {activeFilterCount > 0 && (
                          <button
                            type="button"
                            onClick={clearAllFilters}
                            className="text-[11px] text-[var(--primary)] hover:underline font-semibold cursor-pointer"
                          >
                            Xóa tất cả
                          </button>
                        )}
                      </div>

                      <div className="space-y-1 max-h-64 overflow-y-auto pr-0.5">
                        {[
                          { tag: 'available', label: 'Còn chỗ trống' },
                          { tag: 'open_hours', label: 'Đang mở cửa (24/7)' },
                          { tag: 'Bãi trong nhà', label: 'Bãi trong nhà' },
                          { tag: 'Có sạc EV', label: 'Có sạc EV' },
                          { tag: 'Có mái che', label: 'Có mái che' },
                          { tag: 'Không gian mở', label: 'Không gian mở' },
                        ].map((item) => {
                          const isChecked =
                            selectedTags.includes(item.tag) ||
                            (item.tag === 'available' && activeFilter === 'available') ||
                            (item.tag === 'Bãi trong nhà' && (activeFilter === 'indoor' || selectedTags.includes('indoor'))) ||
                            (item.tag === 'open_hours' && activeFilter === 'open') ||
                            (item.tag === 'Có sạc EV' && activeFilter === 'ev');

                          return (
                            <label
                              key={item.tag}
                              className={`w-full min-h-10 px-2.5 py-2 rounded-lg flex items-center justify-between transition-colors cursor-pointer select-none focus-within:ring-2 focus-within:ring-[var(--primary)] ${isChecked
                                ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                                : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-main)]'
                                }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleFilterTag(item.tag)}
                                className="sr-only peer"
                              />
                              <span className="truncate">{item.label}</span>
                              <div
                                aria-hidden="true"
                                className={`size-4 rounded flex items-center justify-center border transition-all shrink-0 peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--primary)] ${isChecked
                                  ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--on-primary)]'
                                  : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]'
                                  }`}
                              >
                                {isChecked && <Check className="size-3 stroke-[3]" />}
                              </div>
                            </label>
                          );
                        })}
                      </div>

                      {/* Bán kính tìm kiếm (Haversine 5 - 10 km) */}
                      <div className="pt-2.5 mt-2 border-t border-[var(--border-main)]">
                        <div className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider mb-2 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <Crosshair className="size-3.5 text-[var(--primary)]" />
                            <span>Bán kính tìm kiếm</span>
                          </span>
                          {selectedRadius && (
                            <span className="text-[10px] text-[var(--primary)] font-semibold lowercase">
                              {selectedRadius >= 1000 ? `≤ ${selectedRadius / 1000} km` : `≤ ${selectedRadius} m`}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[
                            { label: 'Tất cả', value: null },
                            { label: '≤ 5 km', value: 5000 },
                            { label: '≤ 10 km', value: 10000 },
                          ].map((r) => (
                            <button
                              key={r.label}
                              type="button"
                              data-testid={`radius-opt-${r.value ?? 'all'}`}
                              onClick={() => setSelectedRadius(r.value)}
                              className={`px-2 py-1.5 rounded-lg text-xs font-semibold border transition-all text-center cursor-pointer ${selectedRadius === r.value
                                ? 'bg-[var(--primary)] text-[var(--on-primary)] border-[var(--primary)] shadow-2xs'
                                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-main)]'
                                }`}
                            >
                              {r.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Khoảng giá theo giờ (Dual-Range Slider - US-3.2) */}
                      <div className="pt-2.5 mt-2 border-t border-[var(--border-main)]">
                        <div className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider mb-1 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <CreditCard className="size-3.5 text-[var(--primary)]" />
                            <span>Khoảng giá theo giờ</span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] text-[var(--primary)] font-semibold lowercase">
                              {minPrice === PRICE_MIN && maxPrice === PRICE_MAX
                                ? 'Tất cả giá'
                                : `${(minPrice / 1000)}k – ${(maxPrice / 1000)}k/h`}
                            </span>
                            {(minPrice > PRICE_MIN || maxPrice < PRICE_MAX) && (
                              <button
                                type="button"
                                onClick={() => handleSetPresetPrice('all')}
                                className="text-[10px] text-[var(--text-muted)] hover:text-rose-500 underline cursor-pointer"
                              >
                                Đặt lại
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Dual Range Slider Component */}
                        <div className="px-1 py-2.5">
                          <div className="relative w-full h-6 flex items-center select-none touch-none">
                            {/* Inactive Background Track */}
                            <div className="absolute w-full h-2 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-main)]" />

                            {/* Active Highlighted Range Bar */}
                            <div
                              className="absolute h-2 rounded-full bg-[var(--primary)] pointer-events-none transition-all duration-75"
                              style={{
                                left: `${(minPrice / PRICE_MAX) * 100}%`,
                                width: `${Math.max(0, ((maxPrice - minPrice) / PRICE_MAX) * 100)}%`,
                              }}
                            />

                            {/* Slider 1: Min Handle */}
                            <input
                              type="range"
                              aria-label="Giá theo giờ tối thiểu"
                              data-testid="slider-price-min"
                              min={PRICE_MIN}
                              max={PRICE_MAX}
                              step={PRICE_STEP}
                              value={minPrice}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setMinPrice(Math.min(val, maxPrice - PRICE_STEP));
                              }}
                              className="absolute w-full h-5 appearance-none bg-transparent pointer-events-none focus:outline-none z-20 cursor-pointer
                                focus-visible:[&::-webkit-slider-thumb]:ring-2 focus-visible:[&::-webkit-slider-thumb]:ring-[var(--primary)] focus-visible:[&::-webkit-slider-thumb]:ring-offset-2
                                [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[var(--primary)] [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:active:cursor-grabbing [&::-webkit-slider-thumb]:hover:scale-110
                                focus-visible:[&::-moz-range-thumb]:ring-2 focus-visible:[&::-moz-range-thumb]:ring-[var(--primary)]
                                [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[var(--primary)] [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:cursor-grab"
                            />

                            {/* Slider 2: Max Handle */}
                            <input
                              type="range"
                              aria-label="Giá theo giờ tối đa"
                              data-testid="slider-price-max"
                              min={PRICE_MIN}
                              max={PRICE_MAX}
                              step={PRICE_STEP}
                              value={maxPrice}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setMaxPrice(Math.max(val, minPrice + PRICE_STEP));
                              }}
                              className="absolute w-full h-5 appearance-none bg-transparent pointer-events-none focus:outline-none z-20 cursor-pointer
                                focus-visible:[&::-webkit-slider-thumb]:ring-2 focus-visible:[&::-webkit-slider-thumb]:ring-[var(--primary)] focus-visible:[&::-webkit-slider-thumb]:ring-offset-2
                                [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[var(--primary)] [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:active:cursor-grabbing [&::-webkit-slider-thumb]:hover:scale-110
                                focus-visible:[&::-moz-range-thumb]:ring-2 focus-visible:[&::-moz-range-thumb]:ring-[var(--primary)]
                                [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[var(--primary)] [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:cursor-grab"
                            />
                          </div>

                          {/* Value Display Labels */}
                          <div className="flex items-center justify-between text-[11px] font-semibold mt-2 text-[var(--text-main)]">
                            <div className="flex items-center gap-1 bg-[var(--bg-surface-2)] border border-[var(--border-main)] px-2 py-0.5 rounded-md">
                              <span className="text-[10px] text-[var(--text-muted)] font-normal">Từ:</span>
                              <span>{minPrice.toLocaleString('vi-VN')} đ/h</span>
                            </div>
                            <span className="text-[var(--text-muted)] font-normal text-xs">—</span>
                            <div className="flex items-center gap-1 bg-[var(--bg-surface-2)] border border-[var(--border-main)] px-2 py-0.5 rounded-md">
                              <span className="text-[10px] text-[var(--text-muted)] font-normal">Đến:</span>
                              <span>{maxPrice >= PRICE_MAX ? `${maxPrice.toLocaleString('vi-VN')} đ/h+` : `${maxPrice.toLocaleString('vi-VN')} đ/h`}</span>
                            </div>
                          </div>
                        </div>

                        {/* Quick Preset Buttons */}
                        <div className="grid grid-cols-4 gap-1 mt-1">
                          {[
                            { label: 'Tất cả', value: 'all' },
                            { label: '≤ 20k', value: 'under20k' },
                            { label: '20k–40k', value: '20k-40k' },
                            { label: '≥ 40k', value: 'above40k' },
                          ].map((pr) => (
                            <button
                              key={pr.value}
                              type="button"
                              data-testid={`price-opt-${pr.value}`}
                              onClick={() => handleSetPresetPrice(pr.value as any)}
                              className={`px-1.5 py-1 rounded text-[10px] font-semibold border transition-all text-center cursor-pointer ${selectedPriceRange === pr.value
                                ? 'bg-[var(--primary)] text-[var(--on-primary)] border-[var(--primary)] shadow-2xs'
                                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-main)]'
                                }`}
                            >
                              {pr.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="pt-2.5 mt-2 border-t border-[var(--border-main)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span>
                          Tìm thấy <strong className="text-[var(--text-main)]">{displayedLots.length}</strong> bãi xe
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsFilterDropdownOpen(false)}
                          className="px-3 py-1 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] font-semibold hover:bg-[var(--primary-hover)] transition-colors cursor-pointer"
                        >
                          Xong
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Close Search Panel Button (Cả mobile lẫn web) */}
                <button
                  type="button"
                  data-testid="btn-close-search-panel"
                  onClick={() => setIsSidebarOpen(false)}
                  className="min-h-10 min-w-10 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] rounded-xl border border-[var(--border-main)] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                  title="Ẩn tìm kiếm"
                  aria-label="Ẩn tìm kiếm"
                >
                  <X className="size-4" />
                </button>
              </div>

              {/* Instant Search Autocomplete Dropdown */}
              {isSearchFocused && searchQuery.trim() && (
                <div className="absolute top-[56px] left-3.5 right-3.5 z-50 bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-xl shadow-2xl overflow-hidden max-h-64 overflow-y-auto">
                  <div className="px-3 py-2 text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider bg-[var(--bg-surface-2)] border-b border-[var(--border-main)]">
                    Kết quả tìm kiếm ({searchResults.length})
                  </div>
                  {searchResults.length > 0 ? (
                    searchResults.map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        onClick={() => {
                          handleSelectLot(item, true);
                          setIsSearchFocused(false);
                        }}
                        className="w-full text-left px-3 py-2.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer flex items-center justify-between gap-3 border-b border-[var(--border-main)] last:border-none transition-colors focus-visible:outline-none focus-visible:bg-[var(--bg-surface-hover)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--primary)]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="size-7 bg-[var(--primary-soft)] text-[var(--primary)] rounded-lg flex items-center justify-center shrink-0 border border-[var(--border-accent)]">
                            <SquareParking className="size-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--text-main)] truncate">{item.name}</div>
                            <div className="text-[11px] text-[var(--text-muted)] truncate">{item.address}</div>
                          </div>
                        </div>
                        <div
                          className={`text-[11px] shrink-0 font-bold ${item.availableSpots === 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                        >
                          {item.availableSpots === 0
                            ? '0 chỗ trống'
                            : `${item.availableSpots} chỗ trống`}
                        </div>
                      </button>
                    ))
                  ) : (
                    <div className="p-4 text-center text-xs text-[var(--text-muted)]">
                      Không tìm thấy bãi đỗ nào khớp với "{searchQuery}"
                    </div>
                  )}
                </div>
              )}

              {/* Row 2: Quick Filter Chips (Left) + Pinned Clear / Expand Controls (Right) */}
              <div className="flex items-start gap-1.5">
                <div
                  className={`flex-1 min-w-0 flex items-center gap-1.5 text-xs transition-all ${isFilterExpanded
                    ? 'flex-wrap py-0.5'
                    : 'overflow-x-auto pb-1 filter-chip-scrollbar'
                    }`}
                >
                  {/* Chip Tất cả (Đặt đầu tiên bên trái theo chuẩn UX) */}
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className={`${filterChipBase} ${activeFilterCount === 0 ? activeFilterChip : inactiveFilterChip
                      }`}
                  >
                    Tất cả
                  </button>

                  {/* Chip Giá (US-3.2: Dual Range Slider) */}
                  <button
                    type="button"
                    data-testid="filter-price-under20k"
                    onClick={() => {
                      if (minPrice === PRICE_MIN && maxPrice === 20000) {
                        handleSetPresetPrice('all');
                      } else {
                        handleSetPresetPrice('under20k');
                      }
                    }}
                    className={`${filterChipBase} flex items-center gap-1 ${selectedPriceRange !== 'all' ? activeFilterChip : inactiveFilterChip
                      }`}
                    title="Lọc các bãi xe theo khoảng giá giờ"
                  >
                    <CreditCard className="size-3" />
                    <span>
                      {selectedPriceRange === 'all'
                        ? 'Giá ≤ 20k/h'
                        : selectedPriceRange === 'under20k'
                          ? 'Giá ≤ 20k/h'
                          : selectedPriceRange === '20k-40k'
                            ? 'Giá 20k–40k/h'
                            : selectedPriceRange === 'above40k'
                              ? 'Giá ≥ 40k/h'
                              : `Giá: ${(minPrice / 1000)}k–${(maxPrice / 1000)}k/h`}
                    </span>
                  </button>

                  {/* Chip Bán kính 5 km */}
                  <button
                    type="button"
                    data-testid="filter-radius-5km"
                    onClick={() => setSelectedRadius((prev) => (prev === 5000 ? null : 5000))}
                    className={`${filterChipBase} flex items-center gap-1 ${selectedRadius === 5000 ? activeFilterChip : inactiveFilterChip
                      }`}
                    title="Tìm các bãi xe trong bán kính 5 km (Haversine)"
                  >
                    <Crosshair className="size-3" />
                    <span>Bán kính 5 km</span>
                  </button>

                  {/* Chip Bán kính 10 km */}
                  <button
                    type="button"
                    data-testid="filter-radius-10km"
                    onClick={() => setSelectedRadius((prev) => (prev === 10000 ? null : 10000))}
                    className={`${filterChipBase} flex items-center gap-1 ${selectedRadius === 10000 ? activeFilterChip : inactiveFilterChip
                      }`}
                    title="Tìm các bãi xe trong bán kính 10 km (Haversine)"
                  >
                    <Crosshair className="size-3" />
                    <span>Bán kính 10 km</span>
                  </button>

                  {/* Chip Còn chỗ */}
                  <button
                    type="button"
                    onClick={() => toggleFilterTag('available')}
                    className={`${filterChipBase} ${selectedTags.includes('available') || activeFilter === 'available'
                      ? activeFilterChip
                      : inactiveFilterChip
                      }`}
                  >
                    Còn chỗ
                  </button>

                  {/* Chip Bãi trong nhà */}
                  <button
                    type="button"
                    onClick={() => toggleFilterTag('Bãi trong nhà')}
                    className={`${filterChipBase} ${selectedTags.includes('Bãi trong nhà') || selectedTags.includes('indoor') || activeFilter === 'indoor'
                      ? activeFilterChip
                      : inactiveFilterChip
                      }`}
                  >
                    Bãi trong nhà
                  </button>

                  {/* Chip Có sạc EV */}
                  <button
                    type="button"
                    onClick={() => toggleFilterTag('Có sạc EV')}
                    className={`${filterChipBase} ${selectedTags.includes('Có sạc EV') || activeFilter === 'ev'
                      ? activeFilterChip
                      : inactiveFilterChip
                      }`}
                  >
                    Có sạc EV
                  </button>

                  {/* Chip Có mái che */}
                  <button
                    type="button"
                    onClick={() => toggleFilterTag('Có mái che')}
                    className={`${filterChipBase} ${selectedTags.includes('Có mái che')
                      ? activeFilterChip
                      : inactiveFilterChip
                      }`}
                  >
                    Có mái che
                  </button>

                  {/* Chip Không gian mở */}
                  <button
                    type="button"
                    onClick={() => toggleFilterTag('Không gian mở')}
                    className={`${filterChipBase} ${selectedTags.includes('Không gian mở')
                      ? activeFilterChip
                      : inactiveFilterChip
                      }`}
                  >
                    Không gian mở
                  </button>
                </div>

                {/* Cụm điều khiển cố định bên phải hàng chip: Xóa lọc + Mở rộng/Thu gọn dòng */}
                <div className="flex items-center gap-1 shrink-0 pl-1 border-l border-[var(--border-main)]">
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="px-2 py-1 text-[11px] font-medium text-[var(--status-occ)] hover:bg-[var(--bg-surface-hover)] rounded-lg transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1 shrink-0"
                      title="Xóa bộ lọc"
                    >
                      <X className="size-3" />
                      <span>Xóa lọc</span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="btn-toggle-expand-filters"
                    onClick={() => setIsFilterExpanded((prev) => !prev)}
                    className={`p-1.5 text-xs font-medium transition-colors border rounded-lg cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-accent)] ${isFilterExpanded ? activeFilterChip : inactiveFilterChip
                      }`}
                    aria-label={isFilterExpanded ? 'Thu gọn bộ lọc' : 'Mở rộng bộ lọc'}
                    title={isFilterExpanded ? 'Thu gọn bộ lọc về 1 hàng' : 'Mở bộ lọc ra nhiều hàng'}
                  >
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      className={`transition-transform duration-200 ${isFilterExpanded ? 'rotate-180' : ''}`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* List Header with Sort Criteria (First) & Ascending/Descending Toggle (Second) */}
            <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-[var(--border-main)] text-xs bg-[var(--bg-surface-2)]/60">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--text-main)]">
                <span>{selectedRadius ? `Bán kính ${selectedRadius / 1000} km` : 'Gần bạn'}</span>
                <span className="text-[var(--text-muted)] font-normal">{displayedLots.length} bãi xe</span>
                {selectedRadius && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)]">
                    Đường chim bay
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {/* Dropdown Tiêu chí sắp xếp (2 mũi tên lên/xuống + hover rõ từng lựa chọn) */}
                <div ref={sortMenuRef} className="relative">
                  <button
                    id="sort-by-select"
                    type="button"
                    aria-label="Sắp xếp theo"
                    aria-haspopup="listbox"
                    aria-expanded={isSortMenuOpen}
                    onClick={() => setIsSortMenuOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-main)] hover:border-[var(--border-accent)] text-[var(--text-main)] font-semibold rounded-lg px-2.5 py-1.5 min-h-8 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] cursor-pointer text-[11px] transition-colors"
                  >
                    <span>
                      {sortBy === 'distance'
                        ? 'Khoảng cách'
                        : sortBy === 'price'
                          ? 'Giá theo giờ'
                          : sortBy === 'available'
                            ? 'Số chỗ trống'
                            : 'Đánh giá'}
                    </span>
                    <ChevronsUpDown className="size-3.5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                  </button>

                  {isSortMenuOpen && (
                    <ul
                      role="listbox"
                      aria-label="Sắp xếp theo"
                      className="absolute right-0 top-full mt-1.5 z-40 min-w-[156px] rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-1 shadow-xl space-y-0.5"
                    >
                      {(
                        [
                          { value: 'distance', label: 'Khoảng cách' },
                          { value: 'price', label: 'Giá theo giờ' },
                          { value: 'available', label: 'Số chỗ trống' },
                          { value: 'rating', label: 'Đánh giá' },
                        ] as const
                      ).map((opt) => {
                        const selected = sortBy === opt.value;
                        return (
                          <li key={opt.value} role="option" aria-selected={selected}>
                            <button
                              type="button"
                              onClick={() => {
                                setSortBy(opt.value);
                                if (opt.value === 'distance' || opt.value === 'price') setSortOrder('asc');
                                else setSortOrder('desc');
                                setIsSortMenuOpen(false);
                              }}
                              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-[11px] font-semibold transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                                  : 'text-[var(--text-main)] hover:bg-[var(--primary-soft)] hover:text-[var(--primary)]'
                              }`}
                            >
                              <span>{opt.label}</span>
                              {selected && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* Nút bấm mũi tên đảo chiều sắp xếp: Ascending (Tăng dần) vs Descending (Giảm dần) */}
                <button
                  type="button"
                  data-testid="btn-toggle-sort-order"
                  onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                  title={`Thứ tự: ${sortBy === 'distance'
                    ? sortOrder === 'asc'
                      ? 'Gần nhất đến xa nhất (Click để đảo thành xa nhất trước)'
                      : 'Xa nhất đến gần nhất (Click để đảo thành gần nhất trước)'
                    : sortBy === 'price'
                      ? sortOrder === 'asc'
                        ? 'Giá rẻ đến cao (Click để đảo thành giá cao trước)'
                        : 'Giá cao đến rẻ (Click để đảo thành giá rẻ trước)'
                      : sortBy === 'available'
                        ? sortOrder === 'desc'
                          ? 'Nhiều chỗ đến ít chỗ (Click để đảo thành ít chỗ trước)'
                          : 'Ít chỗ đến nhiều chỗ (Click để đảo thành nhiều chỗ trước)'
                        : sortOrder === 'desc'
                          ? 'Đánh giá cao đến thấp (Click để đảo thành thấp trước)'
                          : 'Đánh giá thấp đến cao (Click để đảo thành cao trước)'
                    }`}
                  aria-label="Đảo chiều sắp xếp"
                  className="flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-accent)] text-[var(--text-main)] transition-colors cursor-pointer select-none"
                >
                  {sortOrder === 'asc' ? (
                    <ArrowUp className="size-3.5 text-[var(--primary)] stroke-[2.5]" />
                  ) : (
                    <ArrowDown className="size-3.5 text-[var(--primary)] stroke-[2.5]" />
                  )}
                  <span className="text-[11px] font-semibold text-[var(--text-main)]">
                    {sortBy === 'distance'
                      ? sortOrder === 'asc'
                        ? 'Gần → Xa'
                        : 'Xa → Gần'
                      : sortBy === 'price'
                        ? sortOrder === 'asc'
                          ? 'Rẻ → Đắt'
                          : 'Đắt → Rẻ'
                        : sortBy === 'available'
                          ? sortOrder === 'desc'
                            ? 'Nhiều → Ít'
                            : 'Ít → Nhiều'
                          : sortOrder === 'desc'
                            ? 'Cao → Thấp'
                            : 'Thấp → Cao'}
                  </span>
                </button>
              </div>
            </div>

            {/* Flat Lots List: No individual cards, no rounded borders on items, separated by dividers */}
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-main)] bg-[var(--bg-surface)]">
              {displayedLots.length > 0 ? (
                displayedLots.map((lot) => {
                  const isSelected = isDetailOpen && !isDetailExiting && lot.id === selectedLotId;
                  const availability = getLotAvailabilityStatus(lot);
                  const isFull = availability === 'full';

                  return (
                    <div
                      key={lot.id}
                      data-testid={`lot-card-${lot.id}`}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={lot.name}
                      onClick={() => handleSelectLot(lot, true)}
                      onKeyDown={(e) => {
                        // Ignore keys bubbling from controls nested inside the card.
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectLot(lot, true);
                        }
                      }}
                      onDoubleClick={() => handleDoubleClickLot(lot)}
                      className={`group p-3 transition-colors cursor-pointer border-b border-[var(--border-main)] relative rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--primary)] ${isSelected
                        ? isFull
                          ? 'bg-[var(--status-occ)]/10 ring-1 ring-inset ring-[var(--status-occ)]/40'
                          : 'bg-[var(--primary-soft)] ring-1 ring-inset ring-[var(--primary)]/40'
                        : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)]/60'
                        }`}
                    >
                      <div className="flex items-start gap-3">
                        {/* Thumbnail with slight rounding */}
                        <div className="relative size-16 overflow-hidden bg-[var(--bg-surface-2)] shrink-0 border border-[var(--border-main)] rounded-lg">
                          <img
                            src={`/parking-thumbnails/${lot.thumbnail.slice(1, -4)}.webp`}
                            width={192}
                            height={192}
                            loading="lazy"
                            decoding="async"
                            alt={lot.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                          <div className="absolute bottom-0 right-0 px-1 py-0.5 bg-black/75 text-[9px] font-semibold text-white rounded-tl flex items-center gap-0.5">
                            <Star className="size-2 text-amber-400 fill-amber-400" />
                            {lot.rating}
                          </div>
                        </div>

                        {/* Content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {/* Chỉ để lại tên bãi xe, không thêm status Hết chỗ / Sắp hết bên cạnh */}
                              <h3 className="text-sm font-semibold text-[var(--text-main)] truncate group-hover:text-[var(--primary)] transition-colors">
                                {lot.name}
                              </h3>
                            </div>
                            <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                              {lot.distance}
                              {'distanceKind' in lot && <span className="opacity-80"> · {lot.distanceKind}</span>}
                            </span>
                          </div>

                          <p className="text-[11px] text-[var(--text-muted)] line-clamp-2 mt-0.5" title={lot.address}>
                            {lot.address}
                          </p>

                          {/* Các tags đặc trưng bãi xe */}
                          {lot.tags && lot.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              <DynamicPricingBadge lotId={isSidebarOpen ? apiLotIds[lot.id] : undefined} />
                              {lot.tags.map((tag) => (
                                <span
                                  key={tag}
                                  data-testid={tag === 'Có sạc EV' ? `badge-ev-${lot.id}` : undefined}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[var(--bg-surface-2)] text-[var(--text-muted)] border border-[var(--border-main)] whitespace-nowrap"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-[var(--border-main)] text-xs">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`size-2 rounded-full shrink-0 ${isFull
                                  ? 'bg-rose-500'
                                  : 'bg-emerald-500'
                                  }`}
                              />
                              <span
                                className={`text-[11px] ${isFull
                                  ? 'text-rose-600 dark:text-rose-400 font-bold'
                                  : 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                  }`}
                              >
                                {isFull
                                  ? '0 chỗ trống'
                                  : `${lot.availableSpots} chỗ trống`}
                              </span>
                            </div>

                            <span className="text-[11px] font-semibold text-[var(--text-main)] shrink-0" data-testid={`lot-price-${lot.id}`}>
                              {lot.priceDisplay}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center flex flex-col items-center justify-center gap-2.5 text-[var(--text-muted)]">
                  <div className="size-10 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-center text-[var(--primary)]">
                    <Crosshair className="size-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[var(--text-main)]">
                      {selectedRadius
                        ? `Không có bãi xe trong bán kính ${selectedRadius / 1000} km`
                        : 'Không tìm thấy bãi đỗ xe phù hợp'}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {selectedRadius
                        ? selectedRadius < 10000
                          ? 'Thử mở rộng bán kính lên 10 km hoặc chọn "Tất cả" để xem thêm bãi xe.'
                          : 'Thử chọn "Tất cả" hoặc di chuyển bản đồ đến khu vực trung tâm.'
                        : 'Thử bỏ bớt tiêu chí lọc hoặc tìm kiếm với từ khóa khác.'}
                    </p>
                  </div>
                  {selectedRadius ? (
                    <div className="flex items-center gap-2 mt-1">
                      {selectedRadius < 10000 && (
                        <button
                          type="button"
                          onClick={() => setSelectedRadius(10000)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--primary)] text-[var(--on-primary)] hover:bg-[var(--primary-hover)] transition-colors cursor-pointer"
                        >
                          Mở rộng 10 km
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedRadius(null)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                      >
                        Bỏ lọc bán kính
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        clearAllFilters();
                        setSearchQuery('');
                      }}
                      className="mt-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--primary)] text-[var(--on-primary)] hover:bg-[var(--primary-hover)] transition-colors cursor-pointer"
                    >
                      Đặt lại bộ lọc
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* PANEL 2: ADJACENT DETAIL TAB (Physical sliding drawer "đóng ra / đóng vô" from behind Panel 1) */}
          {isDetailOpen && selectedLot && lotDetails && (
            <div
              className={`h-full w-full md:w-auto pointer-events-auto flex flex-col overflow-hidden shrink-0 relative z-0 ${isDetailExiting ? 'animate-drawer-close-wrapper' : 'animate-drawer-open-wrapper'
                }`}
            >
              <div
                className={`w-full md:w-[370px] xl:w-[420px] shrink-0 bg-[var(--bg-surface)] border-t border-x-0 border-b-0 md:border border-[var(--border-main)] rounded-t-2xl rounded-b-none md:rounded-2xl shadow-2xl flex flex-col h-full overflow-hidden select-none ${isDetailExiting ? 'animate-drawer-close-card' : 'animate-drawer-open-card'
                  }`}
              >
                {/* Scrollable Content - Hoàn toàn đồng bộ với thông tin tổng quan của tab Đặt chỗ */}
                <div className="w-full shrink-0 flex-1 flex flex-col overflow-y-auto p-4 md:p-5 space-y-4">
                  {/* Mobile drag handle bar */}
                  <div className="w-10 h-1 bg-[var(--border-main)] rounded-full mx-auto -mt-1 mb-1 md:hidden shrink-0" />

                  {/* Header: Tên bãi xe & trạng thái thực tế */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={handleCloseDetail}
                          className="lg:hidden min-h-10 min-w-10 flex items-center justify-center -ml-2 text-[var(--text-muted)] hover:text-[var(--text-main)] rounded-lg hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                          title="Quay lại danh sách"
                          aria-label="Quay lại danh sách"
                        >
                          <ArrowLeft className="size-4" />
                        </button>
                        <h2 className="text-xl font-semibold text-[var(--text-main)] tracking-tight truncate">
                          {lotDetails.name}
                        </h2>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                            isLotFull(selectedLot)
                              ? 'text-[var(--status-occ)] bg-[var(--status-occ)]/10'
                              : 'text-[var(--primary)] bg-[var(--primary-soft)]'
                          }`}
                        >
                          {isLotFull(selectedLot) ? 'Hết chỗ' : 'Đang mở cửa'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleCloseDetail}
                        className="min-h-10 min-w-10 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer rounded-lg hover:bg-[var(--bg-surface-2)] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                        title="Đóng tab chi tiết"
                        aria-label="Đóng tab chi tiết"
                      >
                        <X className="size-4" />
                      </button>
                    </div>

                    {/* Ảnh bãi xe nằm giữa dòng địa chỉ và dòng đánh giá */}
                    <button
                      type="button"
                      className="relative w-full h-44 rounded-2xl overflow-hidden group cursor-pointer border border-[var(--border-main)] bg-[var(--bg-surface-3)] mt-2.5 mb-2.5 shadow-xs block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                      onClick={() => setIsImageModalOpen(true)}
                      title="Nhấn để phóng to ảnh bãi xe"
                      aria-label={`Phóng to ảnh ${lotDetails.name}`}
                    >
                      <img
                        src={lotDetails.imageUrl}
                        alt={lotDetails.name}
                        decoding="async"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = '/parking_cctv.jpg';
                        }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent pointer-events-none" />
                      <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/65 text-white text-[11px] font-medium backdrop-blur-md border border-white/10 group-hover:bg-black/80 transition-colors">
                        <Maximize2 size={12} />
                        <span>Phóng to</span>
                      </div>
                    </button>

                    {/* Dòng đánh giá */}
                    <div className="flex items-center justify-between text-xs pb-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--text-main)] text-xs leading-none">
                          {lotDetails.rating.toFixed(1)}
                        </span>
                        <div className="flex items-center gap-0.5" title={`${lotDetails.rating}/5.0 sao`}>
                          {[1, 2, 3, 4, 5].map((starIndex) => {
                            const isFull = starIndex <= Math.floor(lotDetails.rating);
                            const isHalf = !isFull && starIndex <= Math.ceil(lotDetails.rating);
                            return (
                              <Star
                                key={starIndex}
                                size={13}
                                className={
                                  isFull
                                    ? 'fill-[var(--status-res)] text-[var(--status-res-text)]'
                                    : isHalf
                                      ? 'fill-[var(--status-res)]/50 text-[var(--status-res-text)]'
                                      : 'text-[var(--text-dim)]/30'
                                }
                              />
                            );
                          })}
                        </div>
                        <span className="text-[var(--text-muted)] font-medium">
                          ({lotDetails.reviewCount.toLocaleString('vi-VN')} đánh giá)
                        </span>
                      </div>
                    </div>

                    {/* Dải nút hành động tròn kiểu Google Maps */}
                    <div className="flex items-center justify-around pt-3 pb-1 border-t border-[var(--border-main)] text-center">
                      <button
                        onClick={() => {
                          const url = NavigationService.getDirectionsUrl(
                            { lat: lotDetails.lat, lng: lotDetails.lng, address: lotDetails.address },
                            userLocation
                          );
                          window.open(url, '_blank');
                        }}
                        className="flex flex-col items-center gap-1.5 group cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--primary)] text-[var(--on-primary)] shadow-sm hover:scale-105 active:scale-95 transition-all">
                          <Navigation size={16} className="rotate-45" />
                        </div>
                        <span className="text-[11px] font-medium text-[var(--primary)] group-hover:underline">
                          Đường đi
                        </span>
                      </button>

                      <button
                        onClick={() => setIsSaved(!isSaved)}
                        className="flex flex-col items-center gap-1.5 group cursor-pointer"
                      >
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all ${isSaved
                            ? 'bg-[var(--primary-soft)] border-[var(--border-accent)] text-[var(--primary)]'
                            : 'bg-[var(--bg-surface-2)] border-[var(--border-main)] text-[var(--primary)] hover:border-[var(--border-accent)]'
                            }`}
                        >
                          <Bookmark size={16} className={isSaved ? 'fill-[var(--primary)]' : ''} />
                        </div>
                        <span className="text-[11px] font-medium text-[var(--text-muted)] group-hover:text-[var(--text-main)]">
                          {isSaved ? 'Đã lưu' : 'Lưu'}
                        </span>
                      </button>

                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(window.location.href);
                          setIsCopiedShare(true);
                          setTimeout(() => setIsCopiedShare(false), 2000);
                        }}
                        className="flex flex-col items-center gap-1.5 group cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--primary)] hover:border-[var(--border-accent)] transition-all">
                          <Share2 size={16} />
                        </div>
                        <span className="text-[11px] font-medium text-[var(--text-muted)] group-hover:text-[var(--text-main)]">
                          {isCopiedShare ? 'Đã sao chép' : 'Chia sẻ'}
                        </span>
                      </button>

                      <a
                        href="tel:19006868"
                        className="flex flex-col items-center gap-1.5 group cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--primary)] hover:border-[var(--border-accent)] transition-all">
                          <Phone size={16} />
                        </div>
                        <span className="text-[11px] font-medium text-[var(--text-muted)] group-hover:text-[var(--text-main)]">
                          Gọi điện
                        </span>
                      </a>
                    </div>
                  </div>

                  {/* Tab switcher gạch chân phẳng kiểu Google Maps */}
                  <div className="flex border-b border-[var(--border-main)] text-xs font-semibold">
                    <button
                      onClick={() => setDetailTab('overview')}
                      className={`flex-1 py-2.5 text-center border-b-2 transition-all cursor-pointer ${detailTab === 'overview'
                        ? 'border-[var(--primary)] text-[var(--primary)] font-bold'
                        : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                        }`}
                    >
                      Tổng quan
                    </button>
                    <button
                      onClick={() => setDetailTab('pricing')}
                      className={`flex-1 py-2.5 text-center border-b-2 transition-all cursor-pointer ${detailTab === 'pricing'
                        ? 'border-[var(--primary)] text-[var(--primary)] font-bold'
                        : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                        }`}
                    >
                      Bảng giá dịch vụ
                    </button>
                  </div>

                  {/* ── TAB 1: TỔNG QUAN ────────────────────────────────────────── */}
                  {detailTab === 'overview' && (
                    <div className="divide-y divide-[var(--border-main)] text-xs animate-in fade-in duration-200">
                      {/* 2. Địa chỉ bãi xe */}
                      <div className="py-3.5 flex items-start gap-3">
                        <MapPin size={18} className="text-[var(--primary)] shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-semibold text-[var(--text-main)] leading-snug">
                            {lotDetails.address}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                            {lotDetails.areaSubtext}
                          </div>
                        </div>
                      </div>

                      {/* 3. Giờ hoạt động */}
                      <div className="py-3.5 flex items-start gap-3">
                        <Clock size={18} className="text-[var(--primary)] shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-[var(--text-main)] font-semibold">24/7 liên tục</span>
                          </div>
                        </div>
                      </div>

                      {/* 4. Trạng thái chỗ đỗ & Sức chứa */}
                      <div className="py-3.5 flex items-start gap-3">
                        <Car
                          size={18}
                          className={`shrink-0 mt-0.5 ${isLotFull(selectedLot)
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-[var(--primary)]'
                            }`}
                        />
                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="text-sm font-bold text-[var(--text-main)]">
                              {!lotDetails.hasLiveCapacity ? (
                                <span className="text-xs font-medium text-[var(--text-muted)]">
                                  Chưa đồng bộ số chỗ trống ({lotDetails.totalCapacity} chỗ)
                                </span>
                              ) : isLotFull(selectedLot) ? (
                                <div className="flex items-center gap-2">
                                  <span className="text-base font-black text-rose-600 dark:text-rose-400">
                                    0 chỗ trống
                                  </span>
                                  <span className="text-[var(--text-muted)] font-normal text-xs">
                                    / {lotDetails.totalCapacity} chỗ ô tô
                                  </span>
                                </div>
                              ) : (
                                <>
                                  <span className="text-base font-black text-[var(--primary)]">
                                    {lotDetails.availableSlots}
                                  </span>
                                  <span className="text-[var(--text-muted)] font-normal text-xs">
                                    {' '}
                                    / {lotDetails.totalCapacity} chỗ ô tô còn trống
                                  </span>
                                </>
                              )}
                            </div>
                            <span
                              className={`text-xs font-bold ${isLotFull(selectedLot)
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-[var(--primary)]'
                                }`}
                            >
                              {!lotDetails.hasLiveCapacity
                                ? (facilityError ? 'Mất kết nối máy chủ' : 'Đang đồng bộ...')
                                : isLotFull(selectedLot)
                                  ? 'Hết chỗ'
                                  : `${lotDetails.availPercent}% còn trống`}
                            </span>
                          </div>

                          {/* Thanh tiến độ 4 màu */}
                          <div className="slot-status-palette w-full h-2 rounded-full overflow-hidden flex bg-[var(--bg-surface-2)]">
                            <div
                              style={{ width: `${lotDetails.availPercent}%` }}
                              className="bg-[var(--status-avail)] h-full"
                              title={`Còn trống: ${lotDetails.availableSlots ?? '—'}`}
                            />
                            <div
                              style={{ width: `${lotDetails.occPercent}%` }}
                              className="bg-[var(--status-occ)] h-full"
                              title={`Đang đỗ: ${lotDetails.occupiedSlots ?? '—'}`}
                            />
                            <div
                              style={{ width: `${lotDetails.resPercent}%` }}
                              className="bg-[var(--status-res)] h-full"
                              title={`Đã đặt trước: ${lotDetails.reservedSlots ?? '—'}`}
                            />
                            <div
                              style={{ width: `${lotDetails.maintPercent}%` }}
                              className="bg-[var(--status-unavail)] h-full"
                              title={`Vô hiệu: ${lotDetails.maintenanceSlots ?? '—'}`}
                            />
                          </div>

                          {/* 4 trạng thái nhỏ gọn */}
                          <div className="slot-status-palette grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] pt-0.5">
                            <div className="flex items-center justify-between text-[var(--text-muted)]">
                              <span className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-[var(--status-avail)] shrink-0" />
                                Còn trống:
                              </span>
                              <span className="font-bold text-[var(--text-main)]">
                                {lotDetails.availableSlots ?? '—'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[var(--text-muted)]">
                              <span className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-[var(--status-occ)] shrink-0" />
                                Đang đỗ:
                              </span>
                              <span className="font-bold text-[var(--text-main)]">
                                {lotDetails.occupiedSlots ?? '—'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[var(--text-muted)]">
                              <span className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-[var(--status-res)] shrink-0" />
                                Đã đặt trước:
                              </span>
                              <span className="font-bold text-[var(--text-main)]">
                                {lotDetails.reservedSlots ?? '—'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[var(--text-muted)]">
                              <span className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full slot-unavailable-swatch shrink-0" />
                                Vô hiệu:
                              </span>
                              <span className="font-bold text-[var(--text-main)]">
                                {lotDetails.maintenanceSlots ?? '—'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 5. Biểu phí & Giá cả */}
                      <button
                        type="button"
                        onClick={() => setDetailTab('pricing')}
                        className="w-full text-left py-3.5 flex items-start gap-3 cursor-pointer group hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] rounded-lg"
                      >
                        <CreditCard size={18} className="text-[var(--primary)] shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="text-sm font-bold text-[var(--text-main)]">
                                {lotDetails.basePrice}{' '}
                                <span className="text-xs font-normal text-[var(--text-muted)]">
                                  / {lotDetails.firstBlockMinutes} phút đầu
                                </span>
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                                Miễn phí dưới 15 phút • Xem gói vé tháng
                              </div>
                            </div>
                            <ChevronRight
                              size={16}
                              className="text-[var(--text-dim)] group-hover:text-[var(--primary)] transition-colors shrink-0"
                            />
                          </div>
                        </div>
                      </button>

                      {/* 6. Quy mô & Phân tầng tòa nhà */}
                      <div className="py-3.5 flex items-start gap-3">
                        <Layers size={18} className="text-[var(--primary)] shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0 space-y-2">
                          <button
                            type="button"
                            aria-expanded={isFloorsExpanded}
                            onClick={() => setIsFloorsExpanded(!isFloorsExpanded)}
                            className="w-full text-left flex items-center justify-between cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] rounded-lg"
                          >
                            <div>
                              <div className="text-sm font-bold text-[var(--text-main)]">
                                {lotDetails.isOutdoor
                                  ? 'Bãi đỗ xe mặt đất'
                                  : `${lotDetails.totalFloors} tầng nổi`}{' '}
                                • {lotDetails.totalCapacity} chỗ đỗ
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                                Mặt sàn {lotDetails.width}m × {lotDetails.depth}m • Chiều cao xe tối đa{' '}
                                {lotDetails.floorHeight}m
                              </div>
                            </div>
                            <ChevronDown
                              size={16}
                              className={`text-[var(--text-dim)] group-hover:text-[var(--primary)] transition-transform duration-200 ${isFloorsExpanded ? 'rotate-180' : ''
                                }`}
                            />
                          </button>

                          {/* Danh sách tầng */}
                          {isFloorsExpanded && (
                            <div className="space-y-1.5 pt-1">
                              {lotDetails.floors.map((fl) => (
                                <div
                                  key={fl.floorNumber}
                                  className="flex items-center justify-between py-1 text-xs"
                                >
                                  <span className="text-[var(--text-main)] font-medium">{fl.name}</span>
                                  <span className="font-bold text-[var(--primary)]">
                                    {fl.availableSlots}/{fl.totalSlots} chỗ
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 7. Quy định an toàn & vận hành */}
                      <div className="py-3.5 flex items-start gap-3">
                        <ShieldCheck size={18} className="text-[var(--primary)] shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-bold text-[var(--text-main)]">
                            Quy định an toàn & vận hành
                          </div>
                          <ul className="mt-1.5 space-y-1 text-[11px] text-[var(--text-muted)]">
                            <li className="flex items-center gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] shrink-0" />
                              <span>
                                Tốc độ lưu thông tối đa trong bãi:{' '}
                                <strong className="text-[var(--text-main)] font-semibold">10 km/h</strong>
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] shrink-0" />
                              <span>
                                Vui lòng tắt máy khi dừng đỗ quá{' '}
                                <strong className="text-[var(--text-main)] font-semibold">3 phút</strong>
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] shrink-0" />
                              <span>Không để tài sản có giá trị trên xe khi rời khỏi bãi</span>
                            </li>
                          </ul>
                        </div>
                      </div>

                      {/* 8. Hotline hỗ trợ 24/7 */}
                      <div className="py-3.5 flex items-start gap-3">
                        <Phone size={18} className="text-[var(--primary)] shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-bold text-[var(--text-main)]">
                            Tổng đài hỗ trợ bãi đỗ:{' '}
                            <a
                              href="tel:19006868"
                              className="text-[var(--primary)] hover:underline font-bold"
                            >
                              1900 6868
                            </a>
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                            Đội ngũ kỹ thuật & bảo vệ trực ban tiếp nhận xử lý 24/7
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ── TAB 2: BẢNG GIÁ DỊCH VỤ ───────────────────────────────────── */}
                  {detailTab === 'pricing' && (
                    <div className="divide-y divide-[var(--border-main)] text-xs animate-in fade-in duration-200">
                      {/* 1. Vé lượt theo giờ */}
                      <div className="py-3.5 space-y-2.5">
                        <div className="flex items-center gap-2">
                          <Clock size={16} className="text-[var(--primary)]" />
                          <span className="text-sm font-bold text-[var(--text-main)]">
                            Vé lượt theo giờ
                          </span>
                        </div>
                        <div className="space-y-1.5 pl-6">
                          <div className="flex items-center justify-between py-1">
                            <span className="text-[var(--text-muted)] font-medium">Dưới 15 phút đầu:</span>
                            <span className="font-bold text-[var(--status-avail-text)]">Miễn phí</span>
                          </div>
                          <div className="flex items-center justify-between py-1">
                            <span className="text-[var(--text-muted)] font-medium">{lotDetails.firstBlockMinutes} phút đầu tiên:</span>
                            <span className="font-bold text-[var(--text-main)]">
                              {lotDetails.basePrice}
                            </span>
                          </div>
                          <div className="flex items-center justify-between py-1">
                            <span className="text-[var(--text-muted)] font-medium">
                              Từ giờ thứ 2 trở đi:
                            </span>
                            <span className="font-bold text-[var(--text-main)]">
                              +{lotDetails.isOutdoor ? '8.000' : '10.000'} đ/giờ
                            </span>
                          </div>
                          <div className="flex items-center justify-between py-1">
                            <span className="text-[var(--text-muted)] font-medium">
                              Gửi qua đêm (sau 24h):
                            </span>
                            <span className="font-bold text-[var(--text-main)]">
                              +{lotDetails.isOutdoor ? '60.000' : '75.000'} đ/12h
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* 2. Vé tháng */}
                      <div className="py-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Car size={16} className="text-[var(--primary)]" />
                            <span className="text-sm font-bold text-[var(--text-main)]">
                              Gói thuê bao tháng
                            </span>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] font-bold">
                            Tiết kiệm nhất
                          </span>
                        </div>
                        <div className="space-y-2 pl-6">
                          <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between">
                            <div>
                              <div className="font-bold text-[var(--text-main)]">Xe 4 - 7 chỗ</div>
                              <div className="text-[10px] text-[var(--text-muted)]">
                                Gửi tự do 24/7 theo tháng
                              </div>
                            </div>
                            <div className="text-right">
                              <span className="font-extrabold text-[var(--primary)] text-sm">
                                {(pricingMap[selectedLot.id]?.monthlyFee ?? 0) > 0
                                  ? `${pricingMap[selectedLot.id]?.monthlyFee.toLocaleString('vi-VN')} đ`
                                  : 'Xem báo giá'}
                              </span>
                              <div className="text-[10px] text-[var(--text-muted)]">/tháng</div>
                            </div>
                          </div>
                          <Link
                            to={monthlySubscriptionRoute(facilityInfoMap[selectedLot.id]?.id || selectedLot.id)}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--primary-soft)] px-3 text-xs font-semibold text-[var(--primary)] hover:underline"
                          >
                            Đặt vé tháng <ChevronRight className="size-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Sticky Bottom Booking Section: Chỉ có nút đặt chỗ */}
                <div className="p-4 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)] shrink-0">
                  {isLotFull(selectedLot) ? (
                    <button
                      data-testid="btn-book-lot"
                      disabled={true}
                      className="w-full py-3.5 px-4 rounded-xl bg-[var(--bg-surface)] text-[var(--text-muted)] font-bold text-sm flex items-center justify-center gap-2 border border-[var(--border-main)] cursor-not-allowed select-none transition-colors opacity-65"
                      title="Bãi xe hiện tại đã hết chỗ trống"
                    >
                      <span>Đã hết chỗ</span>
                    </button>
                  ) : (
                    <button
                      data-testid="btn-book-lot"
                      onClick={() => handleDoubleClickLot(selectedLot)}
                      className="w-full py-3.5 px-4 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-[var(--primary-glow)] hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
                    >
                      <Zap size={18} className="fill-current" />
                      <span>Đặt chỗ</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Mobile View Toggle Pill: Map vs List (Chỉ hiện khi chưa mở chi tiết bãi xe và chưa mở tìm kiếm) */}
        {!isSidebarOpen && !isDetailOpen && (
          <div className="lg:hidden absolute bottom-20 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
            <button
              type="button"
              onClick={isSidebarOpen ? () => setIsSidebarOpen(false) : openSidebar}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--bg-surface)]/95 text-[var(--text-main)] border border-[var(--border-main)] shadow-xl text-xs font-bold transition-all active:scale-95 cursor-pointer backdrop-blur-md"
            >
              {isSidebarOpen ? (
                <>
                  <MapPin className="size-3.5 text-[var(--primary)]" />
                  <span>Xem bản đồ</span>
                </>
              ) : (
                <>
                  <SquareParking className="size-3.5 text-[var(--primary)]" />
                  <span>Danh sách ({displayedLots.length})</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* ── 4. MAP TOP-RIGHT FLOATING CONTROLS (Ẩn trên mobile khi đang mở bảng tìm kiếm) ───────────────────────────── */}
        <div className={`absolute top-4 right-4 z-20 flex-col items-end gap-2.5 ${isSidebarOpen ? 'hidden md:flex' : 'flex'}`}>
          {/* Map Zoom & Recenter Dock */}
          <div className="flex flex-col bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-xl shadow-lg divide-y divide-[var(--border-main)] overflow-hidden">
            <button
              type="button"
              onClick={handleZoomIn}
              className="min-h-10 min-w-10 flex items-center justify-center p-2.5 hover:bg-[var(--bg-surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--primary)]"
              title="Phóng to"
              aria-label="Phóng to bản đồ"
            >
              <Plus className="size-4" />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              className="min-h-10 min-w-10 flex items-center justify-center p-2.5 hover:bg-[var(--bg-surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--primary)]"
              title="Thu nhỏ"
              aria-label="Thu nhỏ bản đồ"
            >
              <Minus className="size-4" />
            </button>
            <button
              type="button"
              data-testid="btn-locate-vehicle"
              onClick={handleLocateVehicle}
              className={`min-h-10 min-w-10 flex items-center justify-center p-2.5 hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--primary)] ${isLocatingVehicle
                  ? 'text-sky-500'
                  : userLocation
                    ? 'text-sky-500'
                    : 'text-[var(--text-muted)] hover:text-sky-500'
                }`}
              title="Vị trí của tôi (GPS)"
              aria-label="Định vị vị trí hiện tại"
            >
              {isLocatingVehicle ? (
                <Loader2 className="size-4 animate-spin text-sky-500" />
              ) : (
                <Crosshair className="size-4" />
              )}
            </button>
          </div>

          {/* Toast thông báo nếu gặp lỗi định vị GPS */}
          {showLocationErrorToast && vehicleLocationError && (
            <div
              data-testid="location-error-toast"
              className="bg-amber-500/95 backdrop-blur-md text-white text-xs font-semibold px-3 py-2 rounded-xl shadow-lg flex items-center gap-2 max-w-xs animate-in fade-in slide-in-from-top-2 duration-200"
            >
              <AlertCircle size={14} className="shrink-0" />
              <span className="flex-1">{vehicleLocationError}</span>
              <button
                type="button"
                onClick={() => setShowLocationErrorToast(false)}
                className="hover:opacity-80 min-h-8 min-w-8 flex items-center justify-center rounded cursor-pointer"
                title="Đóng thông báo"
                aria-label="Đóng thông báo"
              >
                <X size={12} />
              </button>
            </div>
          )}
        </div>

        {/* Lightbox Modal xem ảnh bãi xe phóng to - Đặt ở root level để nhận trọn vẹn pointer events */}
        {isImageModalOpen && lotDetails && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200 pointer-events-auto cursor-pointer"
            onClick={() => setIsImageModalOpen(false)}
          >
            <AccessibleDialog
              label={`${lotDetails.name} - Hình ảnh thực tế`}
              onClose={() => setIsImageModalOpen(false)}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-2xl w-full rounded-2xl overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl pointer-events-auto select-none cursor-default"
            >
              <div className="flex items-center justify-between p-3.5 border-b border-[var(--border-main)]">
                <div className="flex items-center gap-2">
                  <Camera size={16} className="text-[var(--primary)]" />
                  <h4 className="font-bold text-sm text-[var(--text-main)]">
                    {lotDetails.name} - Hình ảnh thực tế
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setIsImageModalOpen(false)}
                  className="min-h-10 min-w-10 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                  title="Đóng xem ảnh"
                  aria-label="Đóng xem ảnh"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="relative aspect-video w-full bg-black">
                <img
                  src={lotDetails.imageUrl}
                  alt={lotDetails.name}
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-3.5 bg-[var(--bg-surface-2)] flex items-center justify-between text-xs text-[var(--text-muted)]">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[var(--text-main)]">{lotDetails.rating.toFixed(1)}</span>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((starIndex) => (
                      <Star
                        key={starIndex}
                        size={12}
                        className={
                          starIndex <= Math.floor(lotDetails.rating)
                            ? 'fill-[var(--status-res)] text-[var(--status-res-text)]'
                            : starIndex <= Math.ceil(lotDetails.rating)
                              ? 'fill-[var(--status-res)]/50 text-[var(--status-res-text)]'
                              : 'text-[var(--text-dim)]/30'
                        }
                      />
                    ))}
                  </div>
                  <span>• {lotDetails.reviewCount.toLocaleString('vi-VN')} lượt đánh giá</span>
                </div>
                <span className="truncate max-w-[220px]">{lotDetails.address}</span>
              </div>
            </AccessibleDialog>
          </div>
        )}
      </div>
    </div>
  );
}
