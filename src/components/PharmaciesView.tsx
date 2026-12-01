import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  LocateFixed,
  MapPin,
  MessageSquare,
  Navigation,
  Paperclip,
  Phone,
  Pill,
  Plus,
  ReceiptText,
  Search,
  Send,
  ShoppingBag,
  Star,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import type { GeoCoordinates, Language, Pharmacy, Prescription } from '../types/sehati';
import { CITY_PRESETS } from '../data/seedData';
import { t } from '../data/i18n';
import { calculateDistanceKm } from '../utils/storage';
import {
  SehatiApiService,
  SehatiLocationService,
} from '../services/sehatiServices';
import type {
  AdBannerItem,
  PharmacyChatMessage as ChatMsgType,
  PharmacyProductItem as ProductItemType,
} from '../services/sehatiApi';
import { PremiumBlueBadge } from './PremiumBlueBadge';
import { MapLocationPicker } from './MapLocationPicker';

interface PharmaciesViewProps {
  lang: Language;
  pharmacies: Pharmacy[];
  prescriptions: Prescription[];
  coords: GeoCoordinates;
  authToken?: string | null;
  bannersRefreshKey?: number;
  onUpdateCoords: (next: GeoCoordinates) => void;
  onOrderRefill: (pharmacy: Pharmacy, prescriptionId: string, mode: 'delivery' | 'pickup') => void;
  onAddManualPharmacy: (payload: {
    name: string;
    address: string;
    districtArea: string;
    latitude: number;
    longitude: number;
    is24Hours: boolean;
  }) => Promise<void>;
  onRequireAuth: () => void;
  preselectedRxId?: string | null;
}

type PharmacyFilter = 'all' | 'open24' | 'delivery' | 'insurance';

function numericPharmacyId(ph: Pharmacy): number {
  const digits = ph.id.replace(/\D+/g, '');
  return digits ? Number(digits) : 1;
}

function finalPriceIqd(prod: ProductItemType): number {
  const discount = Math.max(0, Math.min(100, prod.discount_percent ?? 0));
  return Math.floor((prod.price_iqd * (100 - discount)) / 100);
}

export function PharmaciesView({
  lang,
  pharmacies,
  prescriptions,
  coords,
  authToken,
  bannersRefreshKey = 0,
  onUpdateCoords,
  onOrderRefill,
  onAddManualPharmacy,
  onRequireAuth,
  preselectedRxId,
}: PharmaciesViewProps) {
  const dict = t(lang);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PharmacyFilter>('all');
  const [radiusFilter, setRadiusFilter] = useState<'15' | '50' | 'all'>('15');
  const [prioritizePremium, setPrioritizePremium] = useState(true);
  const [locating, setLocating] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>(pharmacies[0]?.id ?? '');
  const [orderPharmacy, setOrderPharmacy] = useState<Pharmacy | null>(null);
  const [selectedRxId, setSelectedRxId] = useState<string>(
    preselectedRxId || prescriptions[0]?.id || '',
  );
  const [fulfillmentMode, setFulfillmentMode] = useState<'delivery' | 'pickup'>('delivery');
  const [orderNotice, setOrderNotice] = useState<string | null>(null);
  const [counterImgError, setCounterImgError] = useState(false);
  const [adBanners, setAdBanners] = useState<AdBannerItem[]>([]);

  // Manual pharmacy modal
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualAddress, setManualAddress] = useState('');
  const [manualDistrict, setManualDistrict] = useState('الحسينية');
  const [manualLatNum, setManualLatNum] = useState<number>(coords.lat);
  const [manualLngNum, setManualLngNum] = useState<number>(coords.lng);
  const [manual24h, setManual24h] = useState(false);
  const [manualBusy, setManualBusy] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  // Products & Chat modal
  const [chatPharmacy, setChatPharmacy] = useState<Pharmacy | null>(null);
  const [products, setProducts] = useState<ProductItemType[]>([]);
  const [messages, setMessages] = useState<ChatMsgType[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  useEffect(() => {
    setManualLatNum(Number(coords.lat.toFixed(4)));
    setManualLngNum(Number(coords.lng.toFixed(4)));
  }, [coords.lat, coords.lng]);

  useEffect(() => {
    if (preselectedRxId) {
      setSelectedRxId(preselectedRxId);
    }
  }, [preselectedRxId]);

  useEffect(() => {
    new SehatiApiService({ authToken })
      .getAdBanners(lang)
      .then((list) =>
        setAdBanners(
          list.filter((b) => b.section === 'pharmacies' || b.section === 'pharmacies_tab'),
        ),
      )
      .catch(() => {});
  }, [authToken, lang, bannersRefreshKey]);

  const enrichedPharmacies = useMemo(() => {
    const q = search.trim().toLowerCase();
    const maxRadius = radiusFilter === '15' ? 15 : radiusFilter === '50' ? 50 : Infinity;
    return pharmacies
      .map((ph) => {
        const lat = ph.lat ?? coords.lat + ph.latOffset;
        const lng = ph.lng ?? coords.lng + ph.lngOffset;
        const distanceKm = calculateDistanceKm(coords.lat, coords.lng, lat, lng);
        const hasPremium = Boolean(ph.isPremium || ph.isFeatured);
        return {
          ...ph,
          lat,
          lng,
          latOffset: ph.lat !== undefined ? ph.lat - coords.lat : ph.latOffset,
          lngOffset: ph.lng !== undefined ? ph.lng - coords.lng : ph.lngOffset,
          distanceKm,
          hasPremium,
        };
      })
      .filter((ph) => {
        if (ph.distanceKm > maxRadius) return false;
        if (filter === 'open24' && !ph.open24Hours) return false;
        if (filter === 'delivery' && !ph.hasDelivery) return false;
        if (filter === 'insurance' && !ph.acceptsInsurance) return false;
        if (!q) return true;
        return (
          ph.name.ar.toLowerCase().includes(q) ||
          ph.name.ku.toLowerCase().includes(q) ||
          ph.name.en.toLowerCase().includes(q) ||
          ph.address.ar.toLowerCase().includes(q) ||
          ph.address.ku.toLowerCase().includes(q) ||
          ph.address.en.toLowerCase().includes(q) ||
          (ph.districtArea ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (prioritizePremium && a.hasPremium !== b.hasPremium) {
          return a.hasPremium ? -1 : 1;
        }
        return a.distanceKm - b.distanceKm;
      });
  }, [pharmacies, coords, filter, radiusFilter, search, prioritizePremium]);

  const activePharmacy =
    enrichedPharmacies.find((p) => p.id === selectedId) ?? enrichedPharmacies[0];

  const handleRequestGps = async () => {
    setLocating(true);
    setGpsStatusMsg(null);
    const loc = await SehatiLocationService.getCurrentOrFallbackLocation(33.76, 44.63);
    setLocating(false);

    if (loc.isFromGps) {
      onUpdateCoords({
        lat: loc.latitude,
        lng: loc.longitude,
        cityLabel: {
          ar: `${loc.latitude.toFixed(3)}, ${loc.longitude.toFixed(3)}`,
          ku: `${loc.latitude.toFixed(3)}, ${loc.longitude.toFixed(3)}`,
          en: `${loc.latitude.toFixed(3)}, ${loc.longitude.toFixed(3)}`,
        },
        source: 'gps',
      });
      setGpsStatusMsg(dict.pharmacies.gpsActive);
    } else {
      onUpdateCoords(CITY_PRESETS[0]);
      setGpsStatusMsg(dict.pharmacies.gpsDenied);
    }
  };

  const handleConfirmOrder = () => {
    if (!orderPharmacy || !selectedRxId) return;
    onOrderRefill(orderPharmacy, selectedRxId, fulfillmentMode);
    setOrderPharmacy(null);
    setOrderNotice(`${dict.pharmacies.orderConfirmed} — ${orderPharmacy.name[lang]}`);
    setTimeout(() => setOrderNotice(null), 5000);
  };

  const sendPrescriptionToChat = async (rx: Prescription) => {
    if (!chatPharmacy) return;
    setChatBusy(true);
    setChatError(null);
    try {
      const api = new SehatiApiService({ authToken });
      const res = await api.sendPharmacyChatMessage({
        lang,
        pharmacyId: numericPharmacyId(chatPharmacy),
        messageType: 'prescription_ref',
        content: `${rx.medicationName[lang]} — ${rx.dosage}`,
        medicalRecordId: Number(rx.id.replace(/\D+/g, '')) || 5001,
      });
      setMessages((prev) => [
        ...prev,
        ...(res.message ? [res.message] : []),
        ...(res.reply ? [res.reply] : []),
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setChatBusy(false);
    }
  };

  const topBanner = adBanners[0];

  return (
    <div className="space-y-8">
      {/* Pharmacies Ad Banner Space matching PharmaciesScreen */}
      <section className="rounded-2xl border border-[#14B8A6]/45 bg-[#ECFDF5] px-5 py-4 text-center dark:border-teal-900 dark:bg-teal-950/40">
        <div className="flex flex-col items-center justify-center gap-2 sm:flex-row">
          <Tag className="h-5 w-5 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
          <p className="text-sm font-bold text-[#0F766E] dark:text-teal-200">
            {topBanner?.titleAr || dict.portal.adBannerDefault}
          </p>
        </div>
      </section>

      {/* Header & Geolocation Controls */}
      <section className="space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold text-[#0F172A] sm:text-3xl dark:text-white">
              {dict.pharmacies.title}
            </h1>
            <p className="max-w-2xl text-sm text-[#475569] dark:text-slate-300">
              {dict.pharmacies.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (!authToken) {
                  onRequireAuth();
                  return;
                }
                setManualError(null);
                setShowManualModal(true);
              }}
              className="inline-flex min-h-[46px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-4 py-2.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#ECFDF5] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
              <span>{dict.portal.addManualPharmacy}</span>
            </button>

            <button
              type="button"
              onClick={handleRequestGps}
              disabled={locating}
              className="inline-flex min-h-[46px] items-center gap-2 whitespace-nowrap rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E] disabled:opacity-60 dark:bg-[#0F766E] dark:hover:bg-[#14B8A6]"
            >
              <LocateFixed className="h-4 w-4" />
              <span>{locating ? dict.pharmacies.locating : dict.pharmacies.useGps}</span>
            </button>
          </div>
        </div>

        {/* City Presets & GPS Status */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-[#FFFFFF] px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-[#475569] dark:text-slate-400">
              {dict.pharmacies.cityPresetsLabel}
            </span>
            {CITY_PRESETS.map((city) => {
              const isSelected =
                coords.source === 'preset' &&
                coords.cityLabel.en === city.cityLabel.en;
              return (
                <button
                  key={city.cityLabel.en}
                  type="button"
                  onClick={() => {
                    onUpdateCoords(city);
                    setGpsStatusMsg(null);
                  }}
                  className={`min-h-[34px] whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'bg-[#0F172A] text-white dark:bg-slate-100 dark:text-[#0F172A]'
                      : 'text-[#475569] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {city.cityLabel[lang]}
                </button>
              );
            })}
          </div>

          <div className="font-data text-[#475569] dark:text-slate-300">
            {gpsStatusMsg ??
              (coords.source === 'gps'
                ? dict.pharmacies.gpsActive
                : dict.pharmacies.gpsFallback)}
          </div>
        </div>

        {/* Search, Filter Chips & Premium Priority Switch */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'open24', 'delivery', 'insurance'] as PharmacyFilter[]).map((key) => {
                const active = filter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`min-h-[40px] whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#0F766E] text-white dark:bg-[#0F766E]'
                        : 'border border-[#CBD5E1] bg-[#FFFFFF] text-[#0F172A] hover:bg-[#ECFDF5] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    {dict.pharmacies.filters[key]}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={dict.pharmacies.searchPlaceholder}
                className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] ps-10 pe-4 py-3 text-sm text-[#0F172A] placeholder:text-[#475569]/70 focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* 15 km Radius Selector + Premium Priority Switch */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#FFFFFF] px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: '15', label: dict.pharmacies.radiusFilter15 },
                  { id: '50', label: dict.pharmacies.radiusFilter50 },
                  { id: 'all', label: dict.pharmacies.radiusFilterAll },
                ] as const
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRadiusFilter(r.id)}
                  className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    radiusFilter === r.id
                      ? 'bg-[#0F766E] text-white'
                      : 'border border-slate-200 bg-[#F8FAFC] text-[#475569] hover:border-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {r.label}
                </button>
              ))}
              <span className="text-xs font-medium text-[#475569] dark:text-slate-400">
                {dict.pharmacies.premium15kmHint}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                {dict.portal.premiumSortLabel}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={prioritizePremium}
                onClick={() => setPrioritizePremium((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  prioritizePremium ? 'bg-[#14B8A6]' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    prioritizePremium
                      ? 'ltr:translate-x-6 rtl:-translate-x-6'
                      : 'ltr:translate-x-1 rtl:-translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {orderNotice && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-[#14B8A6]/40 bg-[#ECFDF5] px-4 py-3 text-xs font-semibold text-[#0F766E] dark:border-teal-900 dark:bg-teal-950/50 dark:text-teal-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>{orderNotice}</span>
          </div>
        )}
      </section>

      {/* Spatial Proximity Map + Pharmacy Directory */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Interactive Proximity Radar Map */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                {dict.pharmacies.mapTitle}
              </h2>
              <span className="font-data text-xs text-[#475569] dark:text-slate-400">
                {coords.lat.toFixed(3)}, {coords.lng.toFixed(3)}
              </span>
            </div>

            <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-slate-200/70 bg-[#F8FAFC] dark:border-slate-800 dark:bg-slate-950">
              <svg viewBox="0 0 360 360" className="h-full w-full">
                {/* Subtle Street Grid */}
                <g className="stroke-slate-200/80 dark:stroke-slate-800/80" strokeWidth="1">
                  <line x1="60" y1="0" x2="60" y2="360" />
                  <line x1="120" y1="0" x2="120" y2="360" />
                  <line x1="240" y1="0" x2="240" y2="360" />
                  <line x1="300" y1="0" x2="300" y2="360" />
                  <line x1="0" y1="60" x2="360" y2="60" />
                  <line x1="0" y1="120" x2="360" y2="120" />
                  <line x1="0" y1="240" x2="360" y2="240" />
                  <line x1="0" y1="300" x2="360" y2="300" />
                </g>

                {/* Distance Rings */}
                <circle
                  cx="180"
                  cy="180"
                  r="55"
                  fill="none"
                  className="stroke-[#14B8A6]/35"
                  strokeDasharray="4 4"
                />
                <circle
                  cx="180"
                  cy="180"
                  r="110"
                  fill="none"
                  className="stroke-[#14B8A6]/25"
                  strokeDasharray="4 4"
                />
                <circle
                  cx="180"
                  cy="180"
                  r="160"
                  fill="none"
                  className="stroke-[#14B8A6]/15"
                  strokeDasharray="4 4"
                />

                {/* User GPS Center */}
                <circle cx="180" cy="180" r="14" className="fill-[#14B8A6]/20" />
                <circle cx="180" cy="180" r="6" className="fill-[#0F766E] dark:fill-[#14B8A6]" />
                <text
                  x="180"
                  y="204"
                  textAnchor="middle"
                  className="fill-[#0F172A] text-[10px] font-semibold dark:fill-slate-300"
                >
                  {dict.pharmacies.youAreHere}
                </text>

                {/* Pharmacy Pins */}
                {enrichedPharmacies.map((ph, idx) => {
                  const px = 180 + ph.lngOffset * 6000;
                  const py = 180 - ph.latOffset * 6000;
                  const isSel = activePharmacy?.id === ph.id;
                  return (
                    <g
                      key={ph.id}
                      onClick={() => setSelectedId(ph.id)}
                      className="cursor-pointer"
                    >
                      {isSel && (
                        <line
                          x1="180"
                          y1="180"
                          x2={px}
                          y2={py}
                          className="stroke-[#0F766E] dark:stroke-[#14B8A6]"
                          strokeWidth="1.5"
                          strokeDasharray="3 3"
                        />
                      )}
                      <circle
                        cx={px}
                        cy={py}
                        r={isSel ? 15 : 12}
                        className={
                          isSel
                            ? 'fill-[#0F766E] dark:fill-[#14B8A6]'
                            : 'fill-white stroke-[#475569] dark:fill-slate-800 dark:stroke-slate-500'
                        }
                        strokeWidth="1.5"
                      />
                      <text
                        x={px}
                        y={py + 4}
                        textAnchor="middle"
                        className={`font-data text-[11px] font-bold ${
                          isSel
                            ? 'fill-white'
                            : 'fill-[#0F172A] dark:fill-slate-100'
                        }`}
                      >
                        {idx + 1}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {activePharmacy && (
            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="text-xs font-medium text-[#475569] dark:text-slate-400">
                {dict.pharmacies.selectedPharmacy}
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0F172A] dark:text-white">
                  <span>{activePharmacy.name[lang]}</span>
                  {activePharmacy.hasPremium && <PremiumBlueBadge lang={lang} sizeClass="h-4 w-4" />}
                </span>
                <span className="font-data text-xs font-semibold text-[#0F766E] dark:text-[#14B8A6]">
                  {activePharmacy.distanceKm} {dict.pharmacies.kmAway}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#475569] dark:text-slate-400">
                {activePharmacy.address[lang]}
              </p>
            </div>
          )}
        </div>

        {/* Pharmacy List */}
        <div className="space-y-4 lg:col-span-7">
          {enrichedPharmacies.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-8 text-center text-sm text-[#475569] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              {dict.pharmacies.emptyPharmacies}
            </div>
          ) : (
            enrichedPharmacies.map((ph, idx) => {
              const isSelected = activePharmacy?.id === ph.id;
              return (
                <article
                  key={ph.id}
                  onClick={() => setSelectedId(ph.id)}
                  className={`cursor-pointer overflow-hidden rounded-2xl border bg-[#FFFFFF] transition-colors dark:bg-slate-900 ${
                    isSelected
                      ? 'border-[#0F766E] dark:border-[#14B8A6]'
                      : 'border-slate-200/90 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                  }`}
                >
                  {ph.isFeatured && ph.imageUrl && !counterImgError && (
                    <div className="h-40 w-full overflow-hidden border-b border-slate-100 dark:border-slate-800">
                      <img
                        src={ph.imageUrl}
                        alt={ph.name[lang]}
                        referrerPolicy="no-referrer"
                        onError={() => setCounterImgError(true)}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}

                  <div className="p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-data inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-[#0F172A] dark:bg-slate-800 dark:text-slate-200">
                            {idx + 1}
                          </span>
                          <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
                            {ph.name[lang]}
                          </h3>
                          {ph.hasPremium && <PremiumBlueBadge lang={lang} />}
                          {ph.isPendingApproval && (
                            <span className="rounded-lg bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
                              {dict.portal.pendingBadge}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-[#475569] dark:text-slate-300">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#475569]" />
                          <span>
                            {ph.districtArea ? `${ph.districtArea} • ` : ''}
                            {ph.address[lang]}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 sm:flex-col sm:items-end sm:gap-1">
                        <span className="font-data text-sm font-bold text-[#0F766E] dark:text-[#14B8A6]">
                          {ph.distanceKm} {dict.pharmacies.kmAway}
                        </span>
                        <span className="font-data inline-flex items-center gap-1 text-xs text-[#475569] dark:text-slate-300">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {ph.rating}
                        </span>
                      </div>
                    </div>

                    {/* Clean Unboxed Operational Metadata */}
                    <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#475569] dark:text-slate-300">
                      <span className="inline-flex items-center gap-1 font-medium text-[#0F766E] dark:text-[#14B8A6]">
                        <Clock className="h-3.5 w-3.5" />
                        {ph.open24Hours ? dict.portal.h24Badge : ph.hoursLabel[lang]}
                      </span>
                      {ph.hasDelivery && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Truck className="h-3.5 w-3.5 text-[#475569]" />
                            {dict.pharmacies.deliveryLabel}
                          </span>
                        </>
                      )}
                      {ph.acceptsInsurance && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{dict.pharmacies.insuranceLabel}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-data">
                        {ph.inStockCount} {dict.pharmacies.inStockReady}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFulfillmentMode(ph.hasDelivery ? 'delivery' : 'pickup');
                          if (!selectedRxId && prescriptions[0]?.id) {
                            setSelectedRxId(prescriptions[0].id);
                          }
                          setOrderPharmacy(ph);
                        }}
                        className="inline-flex min-h-[46px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E] dark:bg-[#0F766E] dark:hover:bg-[#14B8A6]"
                      >
                        <Pill className="h-3.5 w-3.5" />
                        <span>{dict.actions.orderRefill}</span>
                      </button>

                      <a
                        href={`tel:${ph.phone.replace(/\s+/g, '')}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        <span>{dict.actions.call}</span>
                      </a>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedId(ph.id);
                        }}
                        className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        <span>{dict.actions.directions}</span>
                      </button>

                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          setChatPharmacy(ph);
                          setChatError(null);
                          const pid = numericPharmacyId(ph);
                          const api = new SehatiApiService({ authToken });
                          try {
                            const prods = await api.getPharmacyProducts({ lang, pharmacyId: pid });
                            setProducts(prods);
                          } catch {
                            setProducts([]);
                          }
                          if (authToken) {
                            try {
                              const hist = await api.getPharmacyChatMessages({
                                lang,
                                pharmacyId: pid,
                              });
                              setMessages(hist);
                            } catch {
                              setMessages([]);
                            }
                          } else {
                            setMessages([]);
                          }
                        }}
                        className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-[#ECFDF5] px-3.5 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#D1FAE5] dark:border-teal-900 dark:bg-teal-950/50 dark:text-[#14B8A6]"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>{dict.portal.productsAndChat}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* Prescription Refill Modal / Sheet */}
      {orderPharmacy && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setOrderPharmacy(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-3xl border border-slate-200 bg-[#FFFFFF] p-6 shadow-xl sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />
            <h3 className="text-lg font-bold text-[#0F172A] dark:text-white">
              {dict.pharmacies.orderDrawerTitle}
            </h3>
            <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">
              {orderPharmacy.name[lang]} · {orderPharmacy.address[lang]}
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <label className="mb-2 block text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                  {dict.pharmacies.selectPrescription}
                </label>
                <div className="space-y-2">
                  {prescriptions.map((rx) => (
                    <button
                      key={rx.id}
                      type="button"
                      onClick={() => setSelectedRxId(rx.id)}
                      className={`flex min-h-[52px] w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-start text-xs transition-colors ${
                        selectedRxId === rx.id
                          ? 'border-[#0F766E] bg-[#ECFDF5] text-[#0F172A] dark:border-[#14B8A6] dark:bg-teal-950/30 dark:text-white'
                          : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#0F172A] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      <div>
                        <div className="font-bold">{rx.medicationName[lang]}</div>
                        <div className="mt-0.5 text-[#475569] dark:text-slate-400">
                          {rx.frequency[lang]}
                        </div>
                      </div>
                      <span className="font-data text-[#0F766E] dark:text-[#14B8A6]">
                        {rx.refillsRemaining} {dict.records.refillsLeft}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFulfillmentMode('delivery')}
                  disabled={!orderPharmacy.hasDelivery}
                  className={`min-h-[46px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-40 ${
                    fulfillmentMode === 'delivery'
                      ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#0F766E]'
                      : 'border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {dict.pharmacies.deliveryOption}
                </button>
                <button
                  type="button"
                  onClick={() => setFulfillmentMode('pickup')}
                  className={`min-h-[46px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    fulfillmentMode === 'pickup'
                      ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#0F766E]'
                      : 'border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {dict.pharmacies.pickupOption}
                </button>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setOrderPharmacy(null)}
                className="min-h-[46px] rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {dict.actions.cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmOrder}
                className="min-h-[46px] rounded-xl bg-[#0F766E] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0D655E] dark:bg-[#0F766E] dark:hover:bg-[#14B8A6]"
              >
                {dict.pharmacies.submitOrder}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Manual Pharmacy Modal with Interactive MapLocationPicker */}
      {showManualModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setShowManualModal(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e: FormEvent) => {
              e.preventDefault();
              setManualError(null);
              const cleanName = manualName.trim();
              const cleanAddr = manualAddress.trim();
              const validCoords =
                Number.isFinite(manualLatNum) &&
                Number.isFinite(manualLngNum) &&
                manualLatNum >= -90 &&
                manualLatNum <= 90 &&
                manualLngNum >= -180 &&
                manualLngNum <= 180;
              if (cleanName.length < 2 || cleanAddr.length < 3 || !validCoords) {
                setManualError(dict.portal.manualPharmacyError);
                return;
              }
              setManualBusy(true);
              try {
                await onAddManualPharmacy({
                  name: cleanName,
                  address: cleanAddr,
                  districtArea: manualDistrict.trim() || 'الحسينية',
                  latitude: manualLatNum,
                  longitude: manualLngNum,
                  is24Hours: manual24h,
                });
                setManualName('');
                setManualAddress('');
                setManualDistrict('الحسينية');
                setManual24h(false);
                setShowManualModal(false);
              } catch (err) {
                setManualError(
                  err instanceof Error ? err.message : dict.portal.manualPharmacyError,
                );
              } finally {
                setManualBusy(false);
              }
            }}
            className="max-h-[92vh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-3xl border border-slate-200 bg-[#FFFFFF] p-6 shadow-xl sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
                {dict.portal.addManualPharmacy}
              </h3>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                aria-label={dict.actions.close}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#475569] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {manualError && (
              <div className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                {manualError}
              </div>
            )}

            <input
              type="text"
              required
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              placeholder={dict.portal.pharmacyName}
              className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="text"
              value={manualDistrict}
              onChange={(e) => setManualDistrict(e.target.value)}
              placeholder={dict.portal.districtArea}
              className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="text"
              required
              value={manualAddress}
              onChange={(e) => setManualAddress(e.target.value)}
              placeholder={dict.portal.pharmacyAddress}
              className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />

            <MapLocationPicker
              lang={lang}
              lat={manualLatNum}
              lng={manualLngNum}
              onChange={({ lat, lng }) => {
                setManualLatNum(lat);
                setManualLngNum(lng);
              }}
              title={dict.portal.pharmacyMapTitle}
              hint={dict.portal.pharmacyMapHint}
              onPresetSelected={(cityLabel) => {
                if (!manualDistrict.trim()) setManualDistrict(cityLabel);
              }}
            />

            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 pt-1 text-xs font-medium text-[#0F172A] dark:text-slate-200">
              <input
                type="checkbox"
                checked={manual24h}
                onChange={(e) => setManual24h(e.target.checked)}
                className="h-4 w-4 accent-[#0F766E]"
              />
              <span>{dict.portal.is24hCheckbox}</span>
            </label>

            <button
              type="submit"
              disabled={manualBusy}
              className="min-h-[46px] w-full rounded-xl bg-[#0F766E] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0D655E] disabled:opacity-60"
            >
              {dict.portal.savePharmacyBtn}
            </button>
          </form>
        </div>
      )}

      {/* Pharmacy Products (with Discounts) & Chat Modal */}
      {chatPharmacy && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setChatPharmacy(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-[#FFFFFF] p-6 shadow-xl sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="flex items-center gap-1.5 text-base font-bold text-[#0F172A] dark:text-white">
                  <span>{chatPharmacy.name[lang]}</span>
                  {(chatPharmacy.isPremium || chatPharmacy.isFeatured) && (
                    <PremiumBlueBadge lang={lang} />
                  )}
                </h3>
                <p className="text-xs text-[#475569] dark:text-slate-400">
                  {chatPharmacy.districtArea ? `${chatPharmacy.districtArea} • ` : ''}
                  {chatPharmacy.address[lang]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChatPharmacy(null)}
                aria-label={dict.actions.close}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#475569] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Products & Offers Horizontal Carousel */}
            {products.length > 0 && (
              <div className="mt-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-white">
                  <ShoppingBag className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#14B8A6]" />
                  <span>{dict.portal.productsHeading}</span>
                </div>
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {products.map((prod) => {
                    const discount = prod.discount_percent ?? 0;
                    const price = finalPriceIqd(prod);
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => {
                          setChatDraft(
                            `${dict.portal.inquireProductPrefix} ${prod.name} (${price.toLocaleString()} ${dict.portal.iqdLabel})`,
                          );
                        }}
                        className="w-52 shrink-0 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-start text-xs transition-colors hover:border-[#0F766E] hover:bg-[#ECFDF5]/60 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-[#14B8A6]"
                      >
                        <div className="text-[11px] text-[#475569] dark:text-slate-400">
                          {prod.category}
                        </div>
                        <div className="mt-0.5 line-clamp-2 font-bold text-[#0F172A] dark:text-white">
                          {prod.name}
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="font-data font-bold text-[#0F766E] dark:text-[#14B8A6]">
                            {price.toLocaleString()} {dict.portal.iqdLabel}
                          </span>
                          {discount > 0 && (
                            <span className="rounded-md bg-[#ECFDF5] px-1.5 py-0.5 text-[11px] font-bold text-[#0F766E] dark:bg-teal-950/60 dark:text-teal-200">
                              -{discount}%
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Pharmacist Chat Section */}
            <div className="mt-5 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0F172A] dark:text-white">
                  {dict.portal.chatHeading}
                </span>
              </div>

              {!authToken ? (
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 text-center text-xs dark:border-slate-800 dark:bg-slate-800/40">
                  <p className="text-[#475569] dark:text-slate-300">
                    {dict.portal.authRequiredHint}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setChatPharmacy(null);
                      onRequireAuth();
                    }}
                    className="mt-3 min-h-[40px] rounded-xl bg-[#0F766E] px-4 py-1.5 text-xs font-semibold text-white"
                  >
                    {dict.portal.signInBtn}
                  </button>
                </div>
              ) : (
                <>
                  <div className="max-h-52 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 dark:border-slate-800 dark:bg-slate-950">
                    {messages.map((m) => {
                      const isRx =
                        m.messageType === 'prescription' || m.messageType === 'prescription_ref';
                      return (
                        <div
                          key={m.id}
                          className={`max-w-[85%] rounded-xl px-3 py-2 text-xs ${
                            m.sender === 'patient'
                              ? 'ms-auto bg-[#0F766E] text-white'
                              : 'border border-slate-200 bg-[#FFFFFF] text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {isRx && (
                            <div className="mb-1 flex items-center gap-1 font-bold">
                              <ReceiptText className="h-3.5 w-3.5 shrink-0" />
                              <span>{dict.portal.attachRxBtn}</span>
                            </div>
                          )}
                          <div>{m.content}</div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Quick-Attach Saved Prescriptions Row */}
                  {prescriptions.length > 0 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {prescriptions.map((rx) => (
                        <button
                          key={rx.id}
                          type="button"
                          disabled={chatBusy}
                          onClick={() => void sendPrescriptionToChat(rx)}
                          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-[#14B8A6]/40 bg-[#ECFDF5] px-3 py-1.5 text-[11px] font-semibold text-[#0F766E] hover:bg-[#D1FAE5] disabled:opacity-50 dark:border-teal-900 dark:bg-teal-950/50 dark:text-teal-200"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                          <span>{rx.medicationName[lang]}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {chatError && <p className="text-xs text-rose-600">{chatError}</p>}
                  <form
                    onSubmit={async (e: FormEvent) => {
                      e.preventDefault();
                      if (!chatDraft.trim()) return;
                      setChatBusy(true);
                      setChatError(null);
                      try {
                        const api = new SehatiApiService({ authToken });
                        const res = await api.sendPharmacyChatMessage({
                          lang,
                          pharmacyId: numericPharmacyId(chatPharmacy),
                          messageType: 'text',
                          content: chatDraft.trim(),
                        });
                        setChatDraft('');
                        setMessages((prev) => [
                          ...prev,
                          ...(res.message ? [res.message] : []),
                          ...(res.reply ? [res.reply] : []),
                        ]);
                      } catch (err) {
                        setChatError(err instanceof Error ? err.message : 'Failed');
                      } finally {
                        setChatBusy(false);
                      }
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={chatDraft}
                      onChange={(e) => setChatDraft(e.target.value)}
                      placeholder={dict.portal.chatPlaceholder}
                      className="min-h-[46px] flex-1 rounded-xl border border-[#CBD5E1] px-3.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={chatBusy}
                      className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#0D655E]"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{dict.portal.sendMsgBtn}</span>
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
