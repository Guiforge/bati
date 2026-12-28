// Metro does not tree-shake. `import { Sparkles } from "@tamagui/lucide-icons"` runs the
// package index, which requires all 1761 icons: 1.87 MB of source in the bundle for the 74 this
// app draws (measured on the v1.13.0 sourcemap, 14% of it). Each icon also publishes its own
// subpath, so re-exporting from those puts only what is used in the bundle — the same trap, and
// the same fix, as the per-weight font imports in app/_layout.tsx.
//
// Every lucide icon in the app comes through here. Adding one is a line below; nothing else
// should import "@tamagui/lucide-icons" directly. tsconfig.json maps the subpaths to the .d.ts
// the package ships, because its exports map declares no "types" condition.

export { Activity } from "@tamagui/lucide-icons/icons/Activity";
export { AlertCircle } from "@tamagui/lucide-icons/icons/AlertCircle";
export { AlertTriangle } from "@tamagui/lucide-icons/icons/AlertTriangle";
export { ArchiveRestore } from "@tamagui/lucide-icons/icons/ArchiveRestore";
export { ArrowRight } from "@tamagui/lucide-icons/icons/ArrowRight";
export { Award } from "@tamagui/lucide-icons/icons/Award";
export { Bell } from "@tamagui/lucide-icons/icons/Bell";
export { Bike } from "@tamagui/lucide-icons/icons/Bike";
export { BookOpen } from "@tamagui/lucide-icons/icons/BookOpen";
export { Bug } from "@tamagui/lucide-icons/icons/Bug";
export { CalendarDays } from "@tamagui/lucide-icons/icons/CalendarDays";
export { Castle } from "@tamagui/lucide-icons/icons/Castle";
export { Check } from "@tamagui/lucide-icons/icons/Check";
export { ChevronDown } from "@tamagui/lucide-icons/icons/ChevronDown";
export { ChevronLeft } from "@tamagui/lucide-icons/icons/ChevronLeft";
export { ChevronRight } from "@tamagui/lucide-icons/icons/ChevronRight";
export { ChevronUp } from "@tamagui/lucide-icons/icons/ChevronUp";
export { Clock } from "@tamagui/lucide-icons/icons/Clock";
export { CloudUpload } from "@tamagui/lucide-icons/icons/CloudUpload";
export { Code } from "@tamagui/lucide-icons/icons/Code";
export { Crosshair } from "@tamagui/lucide-icons/icons/Crosshair";
export { Download } from "@tamagui/lucide-icons/icons/Download";
export { Drama } from "@tamagui/lucide-icons/icons/Drama";
export { Dumbbell } from "@tamagui/lucide-icons/icons/Dumbbell";
export { ExternalLink } from "@tamagui/lucide-icons/icons/ExternalLink";
export { Eye } from "@tamagui/lucide-icons/icons/Eye";
export { EyeOff } from "@tamagui/lucide-icons/icons/EyeOff";
export { Flame } from "@tamagui/lucide-icons/icons/Flame";
export { FolderDown } from "@tamagui/lucide-icons/icons/FolderDown";
export { Footprints } from "@tamagui/lucide-icons/icons/Footprints";
export { Gem } from "@tamagui/lucide-icons/icons/Gem";
export { Globe } from "@tamagui/lucide-icons/icons/Globe";
export { Hammer } from "@tamagui/lucide-icons/icons/Hammer";
export { HeartPulse } from "@tamagui/lucide-icons/icons/HeartPulse";
export { ImagePlus } from "@tamagui/lucide-icons/icons/ImagePlus";
export { Info } from "@tamagui/lucide-icons/icons/Info";
export { KeyRound } from "@tamagui/lucide-icons/icons/KeyRound";
export { Languages } from "@tamagui/lucide-icons/icons/Languages";
export { Leaf } from "@tamagui/lucide-icons/icons/Leaf";
export { Link2 } from "@tamagui/lucide-icons/icons/Link2";
export { LocateFixed } from "@tamagui/lucide-icons/icons/LocateFixed";
export { Lock } from "@tamagui/lucide-icons/icons/Lock";
export { Map } from "@tamagui/lucide-icons/icons/Map";
export { MapPin } from "@tamagui/lucide-icons/icons/MapPin";
export { MapPinOff } from "@tamagui/lucide-icons/icons/MapPinOff";
export { Medal } from "@tamagui/lucide-icons/icons/Medal";
export { MessagesSquare } from "@tamagui/lucide-icons/icons/MessagesSquare";
export { Minus } from "@tamagui/lucide-icons/icons/Minus";
export { Moon } from "@tamagui/lucide-icons/icons/Moon";
export { MoreHorizontal } from "@tamagui/lucide-icons/icons/MoreHorizontal";
export { Mountain } from "@tamagui/lucide-icons/icons/Mountain";
export { Pause } from "@tamagui/lucide-icons/icons/Pause";
export { Pencil } from "@tamagui/lucide-icons/icons/Pencil";
export { PenLine } from "@tamagui/lucide-icons/icons/PenLine";
export { Play } from "@tamagui/lucide-icons/icons/Play";
export { Plus } from "@tamagui/lucide-icons/icons/Plus";
export { Repeat } from "@tamagui/lucide-icons/icons/Repeat";
export { RotateCcw } from "@tamagui/lucide-icons/icons/RotateCcw";
export { Ruler } from "@tamagui/lucide-icons/icons/Ruler";
export { Scroll } from "@tamagui/lucide-icons/icons/Scroll";
export { ScrollText } from "@tamagui/lucide-icons/icons/ScrollText";
export { Search } from "@tamagui/lucide-icons/icons/Search";
export { Settings } from "@tamagui/lucide-icons/icons/Settings";
export { Share2 } from "@tamagui/lucide-icons/icons/Share2";
export { Shield } from "@tamagui/lucide-icons/icons/Shield";
export { ShieldCheck } from "@tamagui/lucide-icons/icons/ShieldCheck";
export { SkipBack } from "@tamagui/lucide-icons/icons/SkipBack";
export { SkipForward } from "@tamagui/lucide-icons/icons/SkipForward";
export { Skull } from "@tamagui/lucide-icons/icons/Skull";
export { SlidersHorizontal } from "@tamagui/lucide-icons/icons/SlidersHorizontal";
export { Sparkles } from "@tamagui/lucide-icons/icons/Sparkles";
export { Sprout } from "@tamagui/lucide-icons/icons/Sprout";
export { Star } from "@tamagui/lucide-icons/icons/Star";
export { Sunrise } from "@tamagui/lucide-icons/icons/Sunrise";
export { Swords } from "@tamagui/lucide-icons/icons/Swords";
export { Target } from "@tamagui/lucide-icons/icons/Target";
export { Timer } from "@tamagui/lucide-icons/icons/Timer";
export { TreePine } from "@tamagui/lucide-icons/icons/TreePine";
export { TrendingUp } from "@tamagui/lucide-icons/icons/TrendingUp";
export { Trophy } from "@tamagui/lucide-icons/icons/Trophy";
export { Vibrate } from "@tamagui/lucide-icons/icons/Vibrate";
export { Volume2 } from "@tamagui/lucide-icons/icons/Volume2";
export { Wifi } from "@tamagui/lucide-icons/icons/Wifi";
export { Wrench } from "@tamagui/lucide-icons/icons/Wrench";
export { X } from "@tamagui/lucide-icons/icons/X";
export { Zap } from "@tamagui/lucide-icons/icons/Zap";
