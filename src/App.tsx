import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Home,
  Lamp,
  Moon,
  Sun,
  Sunset,
  X,
} from 'lucide-react';
import { FARM_LOCATIONS, FarmLocation, FarmZone, ZONE_META, ZONE_ORDER } from './data/locations';
import { FarmSceneEngine } from './scene/FarmSceneEngine';

function formatHourThai(hour: number): string {
  const normalized = ((hour % 24) + 24) % 24;
  const h = Math.floor(normalized);
  const m = Math.round((normalized - h) * 60);
  const hh = String(m === 60 ? (h + 1) % 24 : h).padStart(2, '0');
  const mm = String(m === 60 ? 0 : m).padStart(2, '0');
  return `${hh}:${mm} น.`;
}

function getPeriodInfo(hour: number): { label: string; isNight: boolean; isDusk: boolean } {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 19.2 || h < 5.8) {
    return { label: 'กลางคืน', isNight: true, isDusk: false };
  }
  if ((h >= 17.0 && h < 19.2) || (h >= 5.8 && h < 7.5)) {
    return { label: h >= 17.0 ? 'ยามเย็น' : 'ยามเช้า', isNight: false, isDusk: true };
  }
  return { label: 'กลางวัน', isNight: false, isDusk: false };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FarmSceneEngine | null>(null);
  const labelElsRef = useRef<Map<string, HTMLButtonElement>>(new Map());

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoneFilter, setZoneFilter] = useState<FarmZone | 'all'>('all');
  const [menuOpen, setMenuOpen] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [timeOfDay, setTimeOfDay] = useState(10.5);

  const period = useMemo(() => getPeriodInfo(timeOfDay), [timeOfDay]);
  const lightsOn = period.isNight || (timeOfDay >= 17.6 && timeOfDay <= 24) || timeOfDay < 6.4;
  const darkUI = period.isNight;

  const selectedLocation: FarmLocation | null = useMemo(
    () => FARM_LOCATIONS.find((l) => l.id === selectedId) ?? null,
    [selectedId],
  );

  const visibleLocations = useMemo(() => {
    if (zoneFilter === 'all') return FARM_LOCATIONS;
    return FARM_LOCATIONS.filter((l) => l.zone === zoneFilter);
  }, [zoneFilter]);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new FarmSceneEngine(
      mount,
      {
        getLabelElement: (id) => labelElsRef.current.get(id) ?? null,
      },
      10.5,
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setTimeOfDay(timeOfDay);
  }, [timeOfDay]);

  useEffect(() => {
    engineRef.current?.setShowLabels(showLabels);
  }, [showLabels]);

  const handleSelectLocation = (id: string) => {
    setSelectedId(id);
    engineRef.current?.flyToLocation(id);
  };

  const handleResetOverview = () => {
    setSelectedId(null);
    engineRef.current?.resetView();
  };

  // High-opacity crisp solid-tinted surfaces (zero backdrop-filter over WebGL!)
  const surfaceClass = darkUI
    ? 'bg-[#121c33]/92 text-slate-100 border border-slate-600/50 shadow-xl'
    : 'bg-[#fffdf7]/92 text-[#3a2818] border border-[#d6c2a3]/80 shadow-lg';

  const mutedTextClass = darkUI ? 'text-slate-300' : 'text-[#7b6144]';

  const subtleDividerClass = darkUI ? 'border-slate-700/70' : 'border-[#e6d7bd]';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#85d6ff]">
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
      />

      {/* Floating 3D-Projected Thai Labels (Zero React re-renders per frame) */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {FARM_LOCATIONS.map((loc) => {
          const isSelected = loc.id === selectedId;
          return (
            <button
              key={loc.id}
              type="button"
              ref={(el) => {
                if (el) labelElsRef.current.set(loc.id, el);
                else labelElsRef.current.delete(loc.id);
              }}
              onClick={() => handleSelectLocation(loc.id)}
              title={`คลิกเพื่อซูมดู ${loc.name}`}
              className={`farm-label font-display cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                isSelected
                  ? 'border-2 border-amber-400 bg-[#b45309] text-white shadow-lg'
                  : darkUI
                    ? 'border border-amber-300/60 bg-[#131d36]/92 text-amber-50 shadow-md hover:border-amber-300 hover:bg-[#1e2d52]'
                    : 'border border-[#c7ab82] bg-[#fffdf7]/95 text-[#3e2b19] shadow-md hover:border-amber-500 hover:bg-amber-50'
              }`}
            >
              {loc.name}
            </button>
          );
        })}
      </div>

      {/* Top-Left Brand Title */}
      <header
        className={`pointer-events-auto absolute top-4 left-4 z-20 rounded-xl px-4 py-2.5 transition-colors ${surfaceClass}`}
      >
        <h1 className="font-display text-base font-bold leading-snug tracking-tight sm:text-lg whitespace-nowrap">
          ชีววิถีเด็กเกษตรพะเยา
        </h1>
        <p className={`font-body text-xs whitespace-nowrap ${mutedTextClass}`}>
          ศูนย์การเรียนรู้เศรษฐกิจพอเพียง · แผนที่ 3 มิติ
        </p>
      </header>

      {/* Left Collapsible Building Selector Menu */}
      <aside
        className={`pointer-events-auto absolute top-24 bottom-5 left-4 z-20 flex flex-col transition-transform duration-200 ease-out ${
          menuOpen ? 'w-60 sm:w-64 translate-x-0' : 'w-auto -translate-x-0'
        }`}
      >
        {menuOpen ? (
          <div className={`flex h-full max-h-[calc(100vh-116px)] flex-col overflow-hidden rounded-xl ${surfaceClass}`}>
            <div className={`flex items-center justify-between border-b px-3.5 py-2.5 ${subtleDividerClass}`}>
              <span className="font-display text-sm font-semibold whitespace-nowrap">
                เลือกชมสถานที่
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleResetOverview}
                  title="มุมมองรวมทั้งศูนย์"
                  className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    darkUI ? 'hover:bg-slate-700/80 text-slate-200' : 'hover:bg-amber-100 text-[#6e4c2a]'
                  }`}
                >
                  <Home className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  title="ซ่อนเมนู"
                  className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    darkUI ? 'hover:bg-slate-700/80 text-slate-200' : 'hover:bg-amber-100 text-[#6e4c2a]'
                  }`}
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Zone filter tabs */}
            <div className={`flex flex-wrap gap-1 border-b px-2.5 py-2 ${subtleDividerClass}`}>
              <button
                type="button"
                onClick={() => setZoneFilter('all')}
                className={`cursor-pointer whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                  zoneFilter === 'all'
                    ? 'bg-amber-600 text-white'
                    : darkUI
                      ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                      : 'bg-[#f4ead8] text-[#6a4e2d] hover:bg-[#ebd9ba]'
                }`}
              >
                ทั้งหมด
              </button>
              {ZONE_ORDER.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoneFilter(z)}
                  className={`cursor-pointer whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                    zoneFilter === z
                      ? 'bg-amber-600 text-white'
                      : darkUI
                        ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                        : 'bg-[#f4ead8] text-[#6a4e2d] hover:bg-[#ebd9ba]'
                  }`}
                >
                  {z === 'front'
                    ? 'ด้านหน้า'
                    : z === 'center'
                      ? 'กลาง'
                      : z === 'left'
                        ? 'ซ้าย'
                        : 'ขวา'}
                </button>
              ))}
            </div>

            {/* Scrollable building list */}
            <div className="farm-scroll flex-1 overflow-y-auto px-2 py-2">
              {visibleLocations.map((loc, idx) => {
                const isSelected = loc.id === selectedId;
                const prevZone = idx > 0 ? visibleLocations[idx - 1].zone : null;
                const showHeader = zoneFilter === 'all' && loc.zone !== prevZone;
                return (
                  <div key={loc.id}>
                    {showHeader && (
                      <div
                        className={`px-2 pt-2.5 pb-1 text-[11px] font-semibold ${mutedTextClass}`}
                      >
                        {ZONE_META[loc.zone].label}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleSelectLocation(loc.id)}
                      className={`mb-0.5 flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                        isSelected
                          ? 'bg-amber-600 text-white shadow-sm'
                          : darkUI
                            ? 'text-slate-100 hover:bg-slate-700/70'
                            : 'text-[#3c2817] hover:bg-amber-100/80'
                      }`}
                    >
                      <span className="truncate">{loc.name}</span>
                      <ChevronRight
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isSelected ? 'text-amber-100' : darkUI ? 'text-slate-500' : 'text-[#b59c78]'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className={`flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${surfaceClass}`}
          >
            <ChevronRight className="h-4 w-4" />
            <span>รายการสถานที่</span>
          </button>
        )}
      </aside>

      {/* Right Day/Night Slider & Label Toggle Panel */}
      <aside className="pointer-events-auto absolute top-4 right-4 z-20 flex w-56 flex-col gap-2.5 sm:w-60">
        <div className={`rounded-xl px-4 py-3 transition-colors ${surfaceClass}`}>
          <div className="mb-2 flex items-center justify-between">
            <span className="font-display text-xs font-semibold whitespace-nowrap">
              เวลา · {period.label}
            </span>
            <span className="font-display tabular-nums text-xs font-bold whitespace-nowrap">
              {formatHourThai(timeOfDay)}
            </span>
          </div>

          <input
            type="range"
            aria-label="ปรับเวลากลางวันและกลางคืน"
            min={6}
            max={24}
            step={0.1}
            value={timeOfDay}
            onChange={(e) => setTimeOfDay(parseFloat(e.target.value))}
            className="daynight-slider"
          />

          <div className={`mt-1.5 flex justify-between text-[10px] tabular-nums ${mutedTextClass}`}>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>24:00</span>
          </div>

          {/* Quick Time Presets */}
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => setTimeOfDay(10.5)}
              className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition-colors ${
                timeOfDay >= 7.5 && timeOfDay < 17
                  ? 'bg-sky-500 text-white'
                  : darkUI
                    ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                    : 'bg-[#f4ead8] text-[#664b2c] hover:bg-[#ead8b9]'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>กลางวัน</span>
            </button>
            <button
              type="button"
              onClick={() => setTimeOfDay(18.1)}
              className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition-colors ${
                timeOfDay >= 17 && timeOfDay < 19.2
                  ? 'bg-orange-500 text-white'
                  : darkUI
                    ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                    : 'bg-[#f4ead8] text-[#664b2c] hover:bg-[#ead8b9]'
              }`}
            >
              <Sunset className="h-3.5 w-3.5" />
              <span>เย็น</span>
            </button>
            <button
              type="button"
              onClick={() => setTimeOfDay(21.5)}
              className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition-colors ${
                timeOfDay >= 19.2 || timeOfDay < 6.4
                  ? 'bg-indigo-600 text-white'
                  : darkUI
                    ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                    : 'bg-[#f4ead8] text-[#664b2c] hover:bg-[#ead8b9]'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              <span>กลางคืน</span>
            </button>
          </div>

          <div
            className={`mt-2.5 flex items-center gap-1.5 border-t pt-2 text-[11px] ${subtleDividerClass} ${
              lightsOn ? 'text-amber-500 font-medium' : mutedTextClass
            }`}
          >
            <Lamp className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {lightsOn ? 'ไฟอาคารและไฟถนนเปิดอยู่' : 'ไฟจะเปิดอัตโนมัติยามค่ำ'}
            </span>
          </div>
        </div>

        {/* Toggle Floating Labels & Reset View */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowLabels((s) => !s)}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${surfaceClass}`}
          >
            {showLabels ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span className="whitespace-nowrap">{showLabels ? 'ซ่อนป้าย' : 'แสดงป้าย'}</span>
          </button>
          <button
            type="button"
            onClick={handleResetOverview}
            className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${surfaceClass}`}
          >
            <Home className="h-3.5 w-3.5" />
            <span className="whitespace-nowrap">ภาพรวม</span>
          </button>
        </div>
      </aside>

      {/* Bottom-Center Info Card when a landmark is selected, otherwise subtle hint */}
      {selectedLocation ? (
        <div
          className={`pointer-events-auto absolute bottom-5 left-1/2 z-20 w-[min(430px,90vw)] -translate-x-1/2 rounded-xl px-5 py-3.5 transition-colors ${surfaceClass}`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className={`font-body text-[11px] font-medium ${mutedTextClass}`}>
                {ZONE_META[selectedLocation.zone].label}
              </div>
              <h2 className="font-display text-base font-bold leading-snug">
                {selectedLocation.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={handleResetOverview}
              aria-label="ปิดรายละเอียดและกลับภาพรวม"
              className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors ${
                darkUI ? 'hover:bg-slate-700 text-slate-300' : 'hover:bg-amber-100 text-[#73512d]'
              }`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className={`font-body mt-1.5 text-xs leading-relaxed sm:text-[13px] ${mutedTextClass}`}>
            {selectedLocation.description}
          </p>
        </div>
      ) : (
        <div
          className={`pointer-events-none absolute bottom-4 left-1/2 z-20 hidden -translate-x-1/2 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[11px] sm:block ${surfaceClass}`}
        >
          ลากเมาส์หมุน 360° · เลื่อนล้อเพื่อซูม · คลิกป้ายชื่อเพื่อเข้าไปดูใกล้ๆ
        </div>
      )}
    </div>
  );
}
