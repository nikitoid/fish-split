import * as React from 'react';
import { Drawer as DrawerPrimitive } from 'vaul';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';

const KEYBOARD_INSET_THRESHOLD_PX = 60;
const MIN_DRAWER_MAX_HEIGHT_PX = 160;

const Drawer = ({
  shouldScaleBackground = true,
  repositionInputs = false,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Root>) => {
  const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)', false);

  return (
    <DrawerPrimitive.Root
      shouldScaleBackground={shouldScaleBackground && !prefersReducedMotion}
      repositionInputs={repositionInputs}
      {...props}
    />
  );
};
Drawer.displayName = 'Drawer';

const DrawerTrigger = DrawerPrimitive.Trigger;
const DrawerPortal = DrawerPrimitive.Portal;
const DrawerClose = DrawerPrimitive.Close;

const DrawerOverlay = React.forwardRef<
  React.ComponentRef<typeof DrawerPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DrawerPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-50 bg-black/60 transition-opacity duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
      className,
    )}
    {...props}
  />
));
DrawerOverlay.displayName = DrawerPrimitive.Overlay.displayName;

const DrawerContent = React.forwardRef<
  React.ComponentRef<typeof DrawerPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Content>
>(({ className, children, onOpenAutoFocus, ...props }, ref) => {
  const [contentEl, setContentEl] = React.useState<React.ComponentRef<
    typeof DrawerPrimitive.Content
  > | null>(null);

  const composedRef = React.useCallback(
    (node: React.ComponentRef<typeof DrawerPrimitive.Content> | null) => {
      setContentEl(node);
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref],
  );

  React.useEffect(() => {
    const viewport = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!viewport || !contentEl) {
      return;
    }

    let rafId: number | null = null;

    const syncViewport = () => {
      rafId = null;
      const isZoomed = typeof viewport.scale === 'number' && viewport.scale > 1.01;
      const bottomInset = isZoomed
        ? 0
        : Math.max(0, Math.round(window.innerHeight - viewport.height - (viewport.offsetTop || 0)));

      if (bottomInset > KEYBOARD_INSET_THRESHOLD_PX) {
        contentEl.style.bottom = `${bottomInset}px`;
        contentEl.style.maxHeight = `${Math.max(
          MIN_DRAWER_MAX_HEIGHT_PX,
          Math.floor(viewport.height * 0.92),
        )}px`;
      } else {
        contentEl.style.bottom = '';
        contentEl.style.maxHeight = '';
      }
    };

    const scheduleSync = () => {
      if (rafId !== null) {
        return;
      }
      rafId = window.requestAnimationFrame(syncViewport);
    };

    syncViewport();
    viewport.addEventListener('resize', scheduleSync);
    viewport.addEventListener('scroll', scheduleSync);
    window.addEventListener('resize', scheduleSync);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      viewport.removeEventListener('resize', scheduleSync);
      viewport.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      contentEl.style.bottom = '';
      contentEl.style.maxHeight = '';
    };
  }, [contentEl]);

  return (
    <DrawerPortal>
      <DrawerOverlay />
      <DrawerPrimitive.Content
        ref={composedRef}
        onOpenAutoFocus={(event) => {
          onOpenAutoFocus?.(event);
          if (!event.defaultPrevented && event.currentTarget instanceof HTMLElement) {
            event.currentTarget.focus({ preventScroll: true });
          }
        }}
        className={cn(
          'fixed inset-x-0 bottom-0 z-50 mt-24 flex max-h-[90dvh] flex-col rounded-t-3xl border border-b-0 border-border bg-surface-1 text-card-foreground shadow-elevation-3 focus:outline-none',
          className,
        )}
        {...props}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-3 mb-1 h-1.5 w-11 shrink-0 rounded-full bg-muted-foreground/35"
        />
        {children}
      </DrawerPrimitive.Content>
    </DrawerPortal>
  );
});
DrawerContent.displayName = 'DrawerContent';

const DrawerHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('grid gap-1 px-4 py-3 text-left', className)} {...props} />
);
DrawerHeader.displayName = 'DrawerHeader';

const DrawerFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn('mt-auto flex flex-col gap-2 px-4 py-3', className)}
    {...props}
  />
);
DrawerFooter.displayName = 'DrawerFooter';

const DrawerTitle = React.forwardRef<
  React.ComponentRef<typeof DrawerPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DrawerPrimitive.Title
    ref={ref}
    className={cn('text-lg font-bold leading-snug text-foreground', className)}
    {...props}
  />
));
DrawerTitle.displayName = DrawerPrimitive.Title.displayName;

const DrawerDescription = React.forwardRef<
  React.ComponentRef<typeof DrawerPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DrawerPrimitive.Description
    ref={ref}
    className={cn('text-sm text-muted-foreground', className)}
    {...props}
  />
));
DrawerDescription.displayName = DrawerPrimitive.Description.displayName;

export {
  Drawer,
  DrawerPortal,
  DrawerOverlay,
  DrawerTrigger,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerFooter,
  DrawerTitle,
  DrawerDescription,
};
