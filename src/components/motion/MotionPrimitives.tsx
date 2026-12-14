import * as React from 'react';
import { createPortal } from 'react-dom';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type HTMLMotionProps,
  type Transition,
} from 'motion/react';
import { cn } from '@/lib/utils';

export const SPRING_TRANSITION: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 30,
};

const REDUCED_TRANSITION: Transition = {
  duration: 0.01,
};

export interface ScreenTransitionProps {
  screenKey: string;
  direction?: 1 | -1;
  className?: string;
  children: React.ReactNode;
}

/** Animated screen wrapper using AnimatePresence for forward/back transitions. */
export function ScreenTransition({
  screenKey,
  direction = 1,
  className,
  children,
}: ScreenTransitionProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={screenKey}
        initial={
          prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: direction * 24 }
        }
        animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
        exit={
          prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -direction * 16 }
        }
        transition={prefersReducedMotion ? REDUCED_TRANSITION : SPRING_TRANSITION}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

const listVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.035,
    },
  },
};

export interface AnimatedListProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
}

/** Staggered vertical list container that keeps pointer events responsive. */
export function AnimatedList({ className, children, ...props }: AnimatedListProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? false : 'hidden'}
      animate="visible"
      variants={prefersReducedMotion ? undefined : listVariants}
      className={cn('flex flex-col gap-3', className)}
      {...props}
    >
      {children}
    </motion.div>
  );
}

const listItemVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: SPRING_TRANSITION,
  },
};

const reducedListItemVariants = {
  hidden: { opacity: 1, y: 0 },
  visible: {
    opacity: 1,
    y: 0,
    transition: REDUCED_TRANSITION,
  },
};

export interface AnimatedListItemProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
}

/** List item with subtle spring entrance inside AnimatedList. */
export function AnimatedListItem({
  className,
  children,
  ...props
}: AnimatedListItemProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      variants={prefersReducedMotion ? reducedListItemVariants : listItemVariants}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

export interface AnimatedCollapseProps {
  isOpen: boolean;
  className?: string;
  children: React.ReactNode;
}

/** Collapsible section animating height and opacity with AnimatePresence. */
export function AnimatedCollapse({
  isOpen,
  className,
  children,
}: AnimatedCollapseProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence initial={false}>
      {isOpen ? (
        <motion.div
          key="collapse-content"
          initial={
            prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }
          }
          animate={
            prefersReducedMotion ? { opacity: 1 } : { height: 'auto', opacity: 1 }
          }
          exit={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
          transition={
            prefersReducedMotion
              ? REDUCED_TRANSITION
              : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
          }
          style={{ overflow: 'hidden' }}
          className={className}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export interface FloatingActionButtonProps extends HTMLMotionProps<'button'> {
  children: React.ReactNode;
}

/** Material 3 style Floating Action Button with spring entrance and tap feedback. */
export const FloatingActionButton = React.forwardRef<
  HTMLButtonElement,
  FloatingActionButtonProps
>(({ className, type = 'button', children, ...props }, ref) => {
  const prefersReducedMotion = useReducedMotion();

  const button = (
    <motion.button
      ref={ref}
      type={type}
      initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
      transition={prefersReducedMotion ? REDUCED_TRANSITION : SPRING_TRANSITION}
      className={cn(
        "fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 inline-flex min-h-[56px] cursor-pointer items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-sm font-bold text-primary-foreground shadow-elevation-3 transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
        className,
      )}
      {...props}
    >
      {children}
    </motion.button>
  );

  if (typeof document === 'undefined') {
    return button;
  }

  return createPortal(button, document.body);
});
FloatingActionButton.displayName = 'FloatingActionButton';
