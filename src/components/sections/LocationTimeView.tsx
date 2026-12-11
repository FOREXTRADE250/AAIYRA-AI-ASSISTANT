import { Clock, LocateFixed, MapPin } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DeviceTelemetry } from '../../types/aaiyra';

interface LocationTimeViewProps {
  browserLocation: DeviceTelemetry['location'] | null;
  androidDevice?: DeviceTelemetry;
  onLocationUpdated: (loc: NonNullable<DeviceTelemetry['location']>) => void;
}

export function LocationTimeView({
  browserLocation,
  androidDevice,
  onLocationUpdated,
}: LocationTimeViewProps) {
  const [now, setNow] = useState(new Date());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const requestGps = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by this browser.');
      return;
    }
    setLoading(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch('/api/location', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracy: pos.coords.accuracy,
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Geocoding failed');
          onLocationUpdated(data.location);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to save location.');
        } finally {
          setLoading(false);
        }
      },
      (geoErr) => {
        setLoading(false);
        setError(geoErr.message || 'Location permission denied.');
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const activeLoc = androidDevice?.location ?? browserLocation;

  return (
    <div className="space-y-6">
      <div className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Real-Time Location & Local Time</h2>
          <p className="text-sm text-slate-400 mt-1">
            Genuine GPS coordinates, reverse-geocoded address, and synchronized system clock.
          </p>
        </div>
        <button
          type="button"
          onClick={requestGps}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-400 text-[#07090F] text-xs font-semibold hover:bg-cyan-300 cursor-pointer"
        >
          <LocateFixed className="w-4 h-4" />
          {loading ? 'Acquiring GPS...' : 'Update Live GPS'}
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Local Clock */}
        <section className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-cyan-400 text-sm font-medium">
            <Clock className="w-4 h-4" />
            Synchronized Local Time
          </div>
          <div className="text-4xl sm:text-5xl font-semibold font-mono tabular-nums text-slate-100">
            {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>
          <div className="text-base text-slate-300">
            {now.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </div>
          <div className="pt-3 border-t border-white/8 text-xs text-slate-400 flex flex-wrap gap-4">
            <span>Time Zone: {tz}</span>
            <span>PC Time: {androidDevice ? 'Synced' : now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        </section>

        {/* GPS & Reverse Geocoded Address */}
        <section className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-violet-300 text-sm font-medium">
            <MapPin className="w-4 h-4" />
            Real-Time GPS Telemetry
          </div>

          {activeLoc ? (
            <div className="space-y-3">
              <div className="text-base font-medium text-slate-100 leading-snug">
                {activeLoc.address || 'Address lookup pending'}
              </div>
              <div className="grid grid-cols-3 gap-3 pt-2">
                <div className="p-3 rounded-xl bg-[#07090F] border border-white/8">
                  <div className="text-xs text-slate-400">Latitude</div>
                  <div className="text-sm font-mono tabular-nums text-slate-100 mt-0.5">
                    {activeLoc.latitude.toFixed(5)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#07090F] border border-white/8">
                  <div className="text-xs text-slate-400">Longitude</div>
                  <div className="text-sm font-mono tabular-nums text-slate-100 mt-0.5">
                    {activeLoc.longitude.toFixed(5)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#07090F] border border-white/8">
                  <div className="text-xs text-slate-400">Accuracy</div>
                  <div className="text-sm font-mono tabular-nums text-slate-100 mt-0.5">
                    {activeLoc.accuracy ? `${Math.round(activeLoc.accuracy)}m` : 'GPS'}
                  </div>
                </div>
              </div>
              <div className="text-xs text-slate-400 tabular-nums">
                Source: {androidDevice?.location ? androidDevice.name : 'Browser GPS'} · Updated{' '}
                {new Date(activeLoc.updatedAt).toLocaleString()}
              </div>
            </div>
          ) : (
            <div className="py-6 text-sm text-slate-400">
              Location has not been shared yet. Click <span className="text-cyan-300">Update Live GPS</span> to grant permission and retrieve your actual coordinates.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
