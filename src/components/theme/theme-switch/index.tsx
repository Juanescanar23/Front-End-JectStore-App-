"use client";

import dynamic from "next/dynamic";
import clsx from "clsx";
import { MoonFilledIcon, SunFilledIcon } from "@/components/common/icons/product-icons";
import { themeSwitchBase, themeSwitchGlyph } from "./appearance";
import { IconSkeleton } from "@/components/common/skeleton/IconSkeleton";

const ThemeSwitcher = dynamic(() => import("./ThemeSwitch"), {
  ssr: false,
  loading: () => <IconSkeleton />,
});

export default function ThemeSwitcherWrapper({ panelPreview = false }: { panelPreview?: boolean }) {
  if (panelPreview) {
    return (
      <span className={clsx(themeSwitchBase, themeSwitchGlyph)} aria-hidden="true">
        <MoonFilledIcon size={20} className="dark:hidden" />
        <SunFilledIcon size={20} className="hidden dark:block" />
      </span>
    );
  }
  return <ThemeSwitcher />;
}
