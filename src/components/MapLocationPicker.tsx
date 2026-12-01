import { useEffect, useState, type MouseEvent } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';
import type { Language } from '../types/sehati';
import { CITY_PRESETS } from '../data/seedData';
import { t } from '../data/i18n';
import { SehatiLocationService } from '../services/sehatiServices';

interface MapLocationPickerProps {
  lang: Language;
  lat: number;
  lng: number;
  onChange: (next: { lat: number; lng: number }) => void;
  title?: string;
  hint?: string;
  error?: string;
  onPresetSelected?: (cityLabel: string) => void;
}

export function MapLocationPicker({
  lang,
  lat,
  lng,
  onChange,
  title,
  hint,
  error,
  onPresetSelected,
}: MapLocationPickerProps) {
  const dict = t(lang);
  const [locating, setLocating] = useState(false);
  const [viewCenter, setViewCenter] = useState<{ lat: number; lng: number }>(() => ({
    lat: Number.isFinite(lat) ? lat : 33.76,
    lng: Number.isFinite(lng) ? lng : 44.63,
  }));

  const safeLat = Number.isFinite(lat) ? lat : 33.76;
  const safeLng = Number.isFinite(lng) ? lng : 44.63;
  const scale = 1800;

  // Re-center the SVG viewport automatically if coordinates move outside visible canvas
  useEffect(() => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (Math.abs(lat - viewCenter.lat) > 0.045 || Math.abs(lng - viewCenter.lng) > 0.075) {
      setViewCenter({ lat, lng });
    }
  }, [lat, lng, viewCenter.lat, viewCenter.lng]);

  const pinX = Math.max(18, Math.min(302, 160 + (safeLng - viewCenter.lng) * scale));
  const pinY = Math.max(18, Math.min(162, 90 - (safeLat - viewCenter.lat) * scale));

  const handleSvgClick = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const relX = ((e.clientX - rect.left) / rect.width) * 320;
    const relY = ((e.clientY - rect.top) / rect.height) * 180;
    const nextLng = Number((viewCenter.lng + (relX - 160) / scale).toFixed(4));
    const nextLat = Number((viewCenter.lat - (relY - 90) / scale).toFixed(4));
    onChange({ lat: nextLat, lng: nextLng });
  };

  const handleUseGps = async () => {
    setLocating(true);
    try {
      const loc = await SehatiLocationService.getCurrentOrFallbackLocation(
        viewCenter.lat,
        viewCenter.lng,
      );
      const nextLat = Number(loc.latitude.toFixed(4));
      const nextLng = Number(loc.longitude.toFixed(4));
      setViewCenter({ lat: nextLat, lng: nextLng });
      onChange({ lat: nextLat, lng: nextLng });
    } finally {
      setLocating(false);
    }
  };

  return (
    <div
      className={`space-y-2.5 rounded-xl border p-3.5 ${
        error
          ? 'border-[#FCA5A5] bg-[#FEF2F2]/50 dark:border-rose-900 dark:bg-rose-950/20'
          : 'border-[#CBD5E1] bg-[#F8FAFC] dark:border-slate-700 dark:bg-slate-800/50'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] dark:text-white">
          <MapPin className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
          <span>{title ?? dict.portal.mapPickerTitle}</span>
        </div>
        <button
          type="button"
          onClick={() => void handleUseGps()}
          disabled={locating}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#0D655E] disabled:opacity-60"
        >
          <LocateFixed className="h-3.5 w-3.5" />
          <span>{locating ? dict.pharmacies.locating : dict.pharmacies.useGps}</span>
        </button>
      </div>

      <p className="text-[11px] text-[#475569] dark:text-slate-400">
        {hint ?? dict.portal.mapPickerHint}
      </p>

      <div className="flex flex-wrap gap-1.5">
        {CITY_PRESETS.map((city) => {
          const isMatch =
            Math.abs(safeLat - city.lat) < 0.008 && Math.abs(safeLng - city.lng) < 0.008;
          return (
            <button
              key={city.cityLabel.en}
              type="button"
              onClick={() => {
                const nextLat = Number(city.lat.toFixed(4));
                const nextLng = Number(city.lng.toFixed(4));
                setViewCenter({ lat: nextLat, lng: nextLng });
                onChange({ lat: nextLat, lng: nextLng });
                onPresetSelected?.(city.cityLabel[lang]);
              }}
              className={`min-h-[34px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                isMatch
                  ? 'bg-[#0F172A] text-white dark:bg-slate-100 dark:text-[#0F172A]'
                  : 'border border-slate-200 bg-[#FFFFFF] text-[#475569] hover:border-[#0F766E] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {city.cityLabel[lang]}
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-[#FFFFFF] dark:border-slate-700 dark:bg-slate-950">
        <svg
          viewBox="0 0 320 180"
          onClick={handleSvgClick}
          className="h-40 w-full cursor-crosshair select-none"
        >
          <g className="stroke-slate-200/80 dark:stroke-slate-800/80" strokeWidth="1">
            <line x1="64" y1="0" x2="64" y2="180" />
            <line x1="128" y1="0" x2="128" y2="180" />
            <line x1="192" y1="0" x2="192" y2="180" />
            <line x1="256" y1="0" x2="256" y2="180" />
            <line x1="0" y1="45" x2="320" y2="45" />
            <line x1="0" y1="90" x2="320" y2="90" />
            <line x1="0" y1="135" x2="320" y2="135" />
          </g>
          <circle
            cx={pinX}
            cy={pinY}
            r="32"
            fill="none"
            className="stroke-[#14B8A6]/40"
            strokeDasharray="3 3"
          />
          <circle cx={pinX} cy={pinY} r="16" className="fill-[#14B8A6]/20" />
          <circle
            cx={pinX}
            cy={pinY}
            r="6"
            className="fill-[#0F766E] stroke-white dark:fill-[#14B8A6]"
            strokeWidth="2"
          />
        </svg>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="block rounded-lg border border-slate-200 bg-[#FFFFFF] px-2.5 py-1.5 text-[11px] focus-within:border-[#0F766E] dark:border-slate-700 dark:bg-slate-900">
          <span className="block text-[10px] font-medium text-[#475569] dark:text-slate-400">
            {dict.portal.latLabel}
          </span>
          <input
            type="number"
            step="0.0001"
            min={-90}
            max={90}
            value={Number.isFinite(lat) ? lat : ''}
            onChange={(e) => {
              const parsed = e.target.value === '' ? Number.NaN : Number(e.target.value);
              onChange({ lat: parsed, lng });
            }}
            className="font-data mt-0.5 w-full bg-transparent text-xs font-bold tabular-nums text-[#0F172A] focus:outline-none dark:text-white"
          />
        </label>
        <label className="block rounded-lg border border-slate-200 bg-[#FFFFFF] px-2.5 py-1.5 text-[11px] focus-within:border-[#0F766E] dark:border-slate-700 dark:bg-slate-900">
          <span className="block text-[10px] font-medium text-[#475569] dark:text-slate-400">
            {dict.portal.lngLabel}
          </span>
          <input
            type="number"
            step="0.0001"
            min={-180}
            max={180}
            value={Number.isFinite(lng) ? lng : ''}
            onChange={(e) => {
              const parsed = e.target.value === '' ? Number.NaN : Number(e.target.value);
              onChange({ lat, lng: parsed });
            }}
            className="font-data mt-0.5 w-full bg-transparent text-xs font-bold tabular-nums text-[#0F172A] focus:outline-none dark:text-white"
          />
        </label>
      </div>

      {error && (
        <p className="text-[11px] font-semibold text-[#B91C1C] dark:text-rose-400">{error}</p>
      )}
    </div>
  );
}

