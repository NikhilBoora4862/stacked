import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

/*
 * Buttons are rounded rectangles (10px), never pills. Primary is brand amber
 * with near-black text; outline is a surface with a line-2 edge. Focus uses
 * the global 2px amber outline from globals.css. Pressing one scales it to
 * 97% (the shared motion curve, --motion-fast).
 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-transparent bg-clip-padding text-sm font-semibold whitespace-nowrap transition-[color,background-color,border-color,transform] duration-(--motion-fast) ease-motion select-none active:not-aria-[haspopup]:not-aria-disabled:scale-[.97] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-amber text-on-amber hover:bg-[color-mix(in_srgb,var(--amber),black_7%)]",
        outline:
          "border-line-2 bg-surface font-medium text-ink hover:bg-surface-2 aria-expanded:bg-surface-2",
        secondary:
          "bg-surface-2 text-ink hover:bg-active aria-expanded:bg-active",
        ghost:
          "font-medium text-ink hover:bg-surface-2 aria-expanded:bg-surface-2",
        destructive:
          "bg-red-bg text-red hover:bg-[color-mix(in_srgb,var(--red-bg),var(--red)_12%)]",
        link: "text-ink underline underline-offset-4 hover:text-amber-text",
      },
      size: {
        default: "h-[38px] px-[13px]",
        xs: "h-7 gap-1 rounded-md px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1 rounded-[9px] px-[11px] text-[13px] [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 px-4 text-[15px]",
        icon: "size-[38px]",
        "icon-xs": "size-7 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
