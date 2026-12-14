import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Plus } from 'lucide-react';
import { domAnimation, LazyMotion } from 'motion/react';
import { describe, expect, it, vi } from 'vitest';
import {
  AnimatedCollapse,
  AnimatedList,
  AnimatedListItem,
  FloatingActionButton,
  ScreenTransition,
} from '@/components/motion/MotionPrimitives';

describe('MotionPrimitives', () => {
  it('ScreenTransition renders and switches screens cleanly', async () => {
    const { rerender } = render(
      <ScreenTransition screenKey="trips" direction={1}>
        <div>Список вылазок</div>
      </ScreenTransition>,
    );

    expect(screen.getByText('Список вылазок')).toBeInTheDocument();

    rerender(
      <ScreenTransition screenKey="trip-1" direction={1}>
        <div>Детали поездки</div>
      </ScreenTransition>,
    );

    await waitFor(() => {
      expect(screen.getByText('Детали поездки')).toBeInTheDocument();
      expect(screen.queryByText('Список вылазок')).not.toBeInTheDocument();
    });
  });

  it('AnimatedList and AnimatedListItem render items and keep pointer clicks working', async () => {
    const user = userEvent.setup();
    const onItemClick = vi.fn();

    render(
      <AnimatedList>
        <AnimatedListItem>
          <button type="button" onClick={onItemClick}>
            Первая трата
          </button>
        </AnimatedListItem>
        <AnimatedListItem>
          <span>Вторая трата</span>
        </AnimatedListItem>
      </AnimatedList>,
    );

    await user.click(screen.getByRole('button', { name: 'Первая трата' }));
    expect(onItemClick).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Вторая трата')).toBeInTheDocument();
  });

  it('AnimatedCollapse mounts and unmounts content when isOpen changes', async () => {
    const { rerender } = render(
      <AnimatedCollapse isOpen={false}>
        <div>Завершённые поездки</div>
      </AnimatedCollapse>,
    );

    expect(screen.queryByText('Завершённые поездки')).not.toBeInTheDocument();

    rerender(
      <AnimatedCollapse isOpen>
        <div>Завершённые поездки</div>
      </AnimatedCollapse>,
    );

    expect(screen.getByText('Завершённые поездки')).toBeInTheDocument();

    rerender(
      <AnimatedCollapse isOpen={false}>
        <div>Завершённые поездки</div>
      </AnimatedCollapse>,
    );

    await waitFor(() => {
      expect(screen.queryByText('Завершённые поездки')).not.toBeInTheDocument();
    });
  });

  it('FloatingActionButton renders accessible button with min-h-[56px] and fires onClick', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(
      <ScreenTransition screenKey="trips" direction={1}>
        <FloatingActionButton onClick={onClick}>
          <Plus aria-hidden="true" />
          Новая вылазка
        </FloatingActionButton>
      </ScreenTransition>,
    );

    const fab = screen.getByRole('button', { name: 'Новая вылазка' });
    expect(fab).toHaveAttribute('type', 'button');
    expect(fab).toHaveClass('min-h-[56px]');
    expect(fab.parentElement).toBe(document.body);

    await user.click(fab);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders all motion primitives cleanly inside strict LazyMotion with domAnimation', () => {
    render(
      <LazyMotion features={domAnimation} strict>
        <ScreenTransition screenKey="trips" direction={1}>
          <AnimatedList>
            <AnimatedListItem>
              <span>Элемент</span>
            </AnimatedListItem>
          </AnimatedList>
          <AnimatedCollapse isOpen>
            <div>Раскрыто</div>
          </AnimatedCollapse>
          <FloatingActionButton onClick={vi.fn()}>
            <Plus aria-hidden="true" />
            Создать
          </FloatingActionButton>
        </ScreenTransition>
      </LazyMotion>,
    );

    expect(screen.getByText('Элемент')).toBeInTheDocument();
    expect(screen.getByText('Раскрыто')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Создать' })).toBeInTheDocument();
  });
});
