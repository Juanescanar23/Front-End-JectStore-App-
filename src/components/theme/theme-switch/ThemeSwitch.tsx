"use client";

import { FC } from "react";
import { VisuallyHidden } from "@react-aria/visually-hidden";
import { SwitchProps, useSwitch } from "@heroui/switch";
import { useTheme } from "next-themes";
import clsx from "clsx";
import { MoonFilledIcon, SunFilledIcon } from "@/components/common/icons/product-icons";

import { themeSwitchBase, themeSwitchGlyph } from "./appearance";
import { IconSkeleton } from "@/components/common/skeleton/IconSkeleton";

export interface ThemeSwitchProps {
  className?: string;
  classNames?: SwitchProps["classNames"];
}

const ThemeSwitch: FC<ThemeSwitchProps> = ({ className, classNames }) => {
  const { setTheme, resolvedTheme } = useTheme();

  const isReady = resolvedTheme !== undefined;
  const isDark = resolvedTheme === "dark";

  const onChange = () => {
    const newTheme = isDark ? "light" : "dark";
    setTheme(newTheme);
  };

  const {
    Component,
    slots,
    getBaseProps,
    getInputProps,
    getWrapperProps,
  } = useSwitch({
    isSelected: isDark,
    "aria-label": `Switch to ${isDark ? "light" : "dark"} mode`,
    onChange,
  });

  if (!isReady) {
    return <IconSkeleton />;
  }

  return (
    <Component
      {...getBaseProps({
        className: clsx(
          themeSwitchBase,
          className,
          classNames?.base
        ),
      })}
    >
      <VisuallyHidden>
        <input {...getInputProps()} />
      </VisuallyHidden>

      <div
        {...getWrapperProps()}
        className={slots.wrapper({
          class: clsx(
            [
              "mx-0 h-auto w-auto rounded-lg bg-transparent px-0 pt-px",
              "flex items-center justify-center",
              "group-data-[selected=true]:bg-transparent",
              themeSwitchGlyph,
            ],
            classNames?.wrapper
          ),
        })}
      >
        {isDark ? <SunFilledIcon size={20} /> : <MoonFilledIcon size={20} />}
      </div>
    </Component>
  );
};

export default ThemeSwitch;
