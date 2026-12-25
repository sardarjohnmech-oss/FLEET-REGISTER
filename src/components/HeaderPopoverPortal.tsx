import React, { useCallback, useLayoutEffect, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface HeaderPopoverPortalProps {
  anchorEl: HTMLElement | null;
  onClose: () => void;
  children: React.ReactNode;
  /** Fixed pixel width, or 'auto' to size to content. Defaults to 256 (w-64). */
  width?: number | 'auto';
  /** Align right edge to anchor right edge when space allows. */
  preferRight?: boolean;
  /** Extra classes applied to the floating container. */
  className?: string;
}

export const HeaderPopoverPortal: React.FC<HeaderPopoverPortalProps> = ({
  anchorEl,
  onClose,
  children,
  width = 256,
  preferRight = false,
  className = '',
}) => {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    maxHeight: number;
    ready: boolean;
  }>({
    top: 0,
    left: 0,
    maxHeight: 480,
    ready: false,
  });

  const updatePosition = useCallback(() => {
    if (!anchorEl) return;
    const anchorRect = anchorEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const gap = 4;

    const measuredW =
      width === 'auto'
        ? popoverRef.current?.offsetWidth || 220
        : Math.min(width, vw - margin * 2);
    const measuredH = Math.min(
      popoverRef.current?.offsetHeight || 300,
      vh - margin * 2
    );

    // Horizontal positioning with clamping inside viewport
    let left = preferRight ? anchorRect.right - measuredW : anchorRect.left;
    if (left + measuredW > vw - margin) {
      left = anchorRect.right - measuredW;
    }
    if (left < margin) {
      left = margin;
    }
    if (left + measuredW > vw - margin) {
      left = Math.max(margin, vw - measuredW - margin);
    }

    // Vertical positioning: prefer below, flip above if needed
    const spaceBelow = vh - anchorRect.bottom - gap - margin;
    const spaceAbove = anchorRect.top - gap - margin;
    let top: number;
    let maxHeight: number;

    if (measuredH <= spaceBelow || spaceBelow >= spaceAbove) {
      top = anchorRect.bottom + gap;
      maxHeight = Math.max(120, vh - top - margin);
      if (top + measuredH > vh - margin) {
        top = Math.max(margin, vh - measuredH - margin);
        maxHeight = Math.max(120, vh - margin * 2);
      }
    } else {
      top = Math.max(margin, anchorRect.top - gap - measuredH);
      maxHeight = Math.max(120, anchorRect.top - gap - margin);
    }

    setCoords({ top, left, maxHeight, ready: true });
  }, [anchorEl, width, preferRight]);

  useLayoutEffect(() => {
    if (!anchorEl) return;
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(raf);
  }, [anchorEl, updatePosition, children]);

  useEffect(() => {
    if (!anchorEl) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (popoverRef.current?.contains(target)) return;
      if (anchorEl.contains(target)) return;
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const handleScroll = (e: Event) => {
      if (popoverRef.current?.contains(e.target as Node)) return;
      onClose();
    };

    const handleResize = () => {
      updatePosition();
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [anchorEl, onClose, updatePosition]);

  if (!anchorEl || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={popoverRef}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: width === 'auto' ? undefined : `${Math.min(width, window.innerWidth - 16)}px`,
        maxHeight: `${coords.maxHeight}px`,
        visibility: coords.ready ? 'visible' : 'hidden',
        zIndex: 9999,
      }}
      className={`overflow-y-auto no-print ${className}`}
    >
      {children}
    </div>,
    document.body
  );
};
