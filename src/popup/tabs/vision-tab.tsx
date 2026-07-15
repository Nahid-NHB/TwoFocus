import {
  ALargeSmall,
  Contrast,
  Eye,
  ImageOff,
  MousePointer2,
  Palette,
  Rows3,
  ScanLine,
  SunDim,
  Type,
} from 'lucide-react';
import { FeatureCard } from '@/components/feature-card';
import { LabeledSlider } from '@/components/labeled-slider';
import { Select } from '@/components/ui/input';
import type { ColorFilter, PageTheme, Settings } from '@/lib/types';
import type { DeepPartial } from '@/lib/types';

interface TabProps {
  settings: Settings;
  update: (patch: DeepPartial<Settings>) => void;
}

export function VisionTab({ settings, update }: TabProps) {
  const v = settings.vision;
  return (
    <div className="space-y-2.5">
      <FeatureCard
        icon={<ALargeSmall />}
        title="Text Size"
        description="Scale text up or down on every page. Remembered across sites."
        checked={v.textScale !== 100}
        onCheckedChange={(on) => update({ vision: { textScale: on ? 125 : 100 } })}
      >
        <LabeledSlider
          label="Text scale"
          value={v.textScale}
          min={50}
          max={250}
          step={5}
          format={(n) => `${n}%`}
          onChange={(textScale) => update({ vision: { textScale } })}
        />
      </FeatureCard>

      <FeatureCard
        icon={<Type />}
        title="OpenDyslexic Font"
        description="Dyslexia-friendly typeface with weighted letterforms."
        checked={v.dyslexicFont}
        onCheckedChange={(dyslexicFont) => update({ vision: { dyslexicFont } })}
      />

      <FeatureCard
        icon={<ScanLine />}
        title="Reading Guide"
        description="A tinted bar that follows your cursor to keep your place."
        checked={v.readingGuide}
        onCheckedChange={(readingGuide) => update({ vision: { readingGuide } })}
      >
        <div className="space-y-3">
          <LabeledSlider
            label="Opacity"
            value={Math.round(v.readingGuideOpacity * 100)}
            min={10}
            max={80}
            format={(n) => `${n}%`}
            onChange={(n) => update({ vision: { readingGuideOpacity: n / 100 } })}
          />
          <LabeledSlider
            label="Height"
            value={v.readingGuideHeight}
            min={16}
            max={90}
            format={(n) => `${n}px`}
            onChange={(readingGuideHeight) => update({ vision: { readingGuideHeight } })}
          />
        </div>
      </FeatureCard>

      <FeatureCard
        icon={<Rows3 />}
        title="Reading Ruler"
        description="Dims the page except a clear window around your cursor."
        checked={v.readingRuler}
        onCheckedChange={(readingRuler) => update({ vision: { readingRuler } })}
      >
        <LabeledSlider
          label="Window height"
          value={v.readingRulerHeight}
          min={60}
          max={320}
          step={10}
          format={(n) => `${n}px`}
          onChange={(readingRulerHeight) => update({ vision: { readingRulerHeight } })}
        />
      </FeatureCard>

      <FeatureCard
        icon={<Contrast />}
        title="High Contrast"
        description="Boosts contrast and underlines links for readability."
        checked={v.highContrast}
        onCheckedChange={(highContrast) => update({ vision: { highContrast } })}
      />

      <FeatureCard
        icon={<Eye />}
        title="Page Theme"
        description="Force pages into dark or light appearance."
        checked={v.pageTheme !== 'none'}
        onCheckedChange={(on) => update({ vision: { pageTheme: on ? 'dark' : 'none' } })}
      >
        <label className="flex items-center justify-between gap-3 text-xs font-medium">
          Theme
          <Select
            className="w-32"
            value={v.pageTheme}
            onChange={(e) => update({ vision: { pageTheme: e.target.value as PageTheme } })}
          >
            <option value="dark">Dark Mode</option>
            <option value="light">Light Mode</option>
            <option value="none">Off</option>
          </Select>
        </label>
      </FeatureCard>

      <FeatureCard
        icon={<Palette />}
        title="Color Blindness Filter"
        description="SVG color filters for protanopia, deuteranopia, tritanopia and achromatopsia."
        checked={v.colorFilter !== 'none'}
        onCheckedChange={(on) => update({ vision: { colorFilter: on ? 'deuteranopia' : 'none' } })}
      >
        <label className="flex items-center justify-between gap-3 text-xs font-medium">
          Filter
          <Select
            className="w-40"
            value={v.colorFilter}
            onChange={(e) => update({ vision: { colorFilter: e.target.value as ColorFilter } })}
          >
            <option value="protanopia">Protanopia</option>
            <option value="deuteranopia">Deuteranopia</option>
            <option value="tritanopia">Tritanopia</option>
            <option value="achromatopsia">Achromatopsia</option>
            <option value="none">Off</option>
          </Select>
        </label>
      </FeatureCard>

      <FeatureCard
        icon={<ImageOff />}
        title="Hide Images"
        description="Hides pictures and background images to reduce clutter."
        checked={v.hideImages}
        onCheckedChange={(hideImages) => update({ vision: { hideImages } })}
      />

      <FeatureCard
        icon={<SunDim />}
        title="Reduce Brightness"
        description="Dims the whole page for light sensitivity."
        checked={v.brightness !== 100}
        onCheckedChange={(on) => update({ vision: { brightness: on ? 75 : 100 } })}
      >
        <LabeledSlider
          label="Brightness"
          value={v.brightness}
          min={30}
          max={100}
          step={5}
          format={(n) => `${n}%`}
          onChange={(brightness) => update({ vision: { brightness } })}
        />
      </FeatureCard>

      <FeatureCard
        icon={<MousePointer2 />}
        title="Large Cursor"
        description="Enlarges the pointer so it is easier to track."
        checked={v.bigCursor}
        onCheckedChange={(bigCursor) => update({ vision: { bigCursor } })}
      />
    </div>
  );
}
