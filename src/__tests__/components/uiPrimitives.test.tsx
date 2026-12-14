import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Plus } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Avatar, AvatarFallback, AvatarGroup, AvatarGroupCount } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

describe('shadcn/ui primitives', () => {
  it('renders Avatar with AvatarFallback, AvatarGroup and AvatarGroupCount', () => {
    render(
      <AvatarGroup>
        <Avatar>
          <AvatarFallback>АП</AvatarFallback>
        </Avatar>
        <Avatar size="sm">
          <AvatarFallback>МИ</AvatarFallback>
        </Avatar>
        <AvatarGroupCount>+2</AvatarGroupCount>
      </AvatarGroup>,
    );

    expect(screen.getByText('АП')).toBeInTheDocument();
    expect(screen.getByText('МИ')).toBeInTheDocument();
    expect(screen.getByText('+2')).toBeInTheDocument();
  });

  it('renders Separator and Skeleton with semantic data-slot attributes', () => {
    const { container } = render(
      <div>
        <Separator data-testid="sep" />
        <Skeleton data-testid="skel" className="h-6 w-24" />
      </div>,
    );

    expect(screen.getByTestId('sep')).toHaveAttribute('data-slot', 'separator');
    expect(screen.getByTestId('skel')).toHaveAttribute('data-slot', 'skeleton');
    expect(container.querySelector('[data-slot="skeleton"]')).toHaveClass('bg-surface-2');
  });

  it('switches ToggleGroupItem value and updates data-state', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    render(
      <ToggleGroup type="single" defaultValue="RUB" onValueChange={onValueChange}>
        <ToggleGroupItem value="RUB">RUB</ToggleGroupItem>
        <ToggleGroupItem value="USD">USD</ToggleGroupItem>
        <ToggleGroupItem value="EUR">EUR</ToggleGroupItem>
      </ToggleGroup>,
    );

    const rubBtn = screen.getByRole('radio', { name: 'RUB' });
    const usdBtn = screen.getByRole('radio', { name: 'USD' });

    expect(rubBtn).toHaveAttribute('data-state', 'on');
    expect(usdBtn).toHaveAttribute('data-state', 'off');

    await user.click(usdBtn);

    expect(onValueChange).toHaveBeenCalledWith('USD');
    expect(usdBtn).toHaveAttribute('data-state', 'on');
    expect(rubBtn).toHaveAttribute('data-state', 'off');
  });

  it('opens AlertDialog and handles confirm and cancel actions', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="destructive">Удалить</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить трату?</AlertDialogTitle>
            <AlertDialogDescription>Это действие нельзя отменить.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onConfirm}>
              Подтвердить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
    );

    await user.click(screen.getByRole('button', { name: 'Удалить' }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText('Удалить трату?')).toBeInTheDocument();
    const alertOverlay = document.querySelector('[data-slot="alert-dialog-overlay"]');
    expect(alertOverlay).toBeInTheDocument();
    expect(alertOverlay).not.toHaveClass('backdrop-blur-[2px]');

    await user.click(screen.getByRole('button', { name: 'Подтвердить' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Удалить' }));
    await user.click(screen.getByRole('button', { name: 'Отмена' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('supports tactile feedback, data-icon, size-11 icon Button, and interactive Card', () => {
    render(
      <div>
        <Button>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Добавить
        </Button>
        <Button size="icon" aria-label="Добавить иконкой">
          <Plus aria-hidden="true" />
        </Button>
        <Card interactive data-testid="interactive-card">
          <CardContent>Карточка</CardContent>
        </Card>
      </div>,
    );

    const textButton = screen.getByRole('button', { name: 'Добавить' });
    const iconButton = screen.getByRole('button', { name: 'Добавить иконкой' });
    const interactiveCard = screen.getByTestId('interactive-card');

    expect(textButton).toHaveClass(
      'active:scale-[0.98]',
      'transition-[transform,background-color,border-color,color,opacity]',
    );
    expect(textButton).not.toHaveClass('transition-all');
    expect(textButton.querySelector('[data-icon="inline-start"]')).toBeInTheDocument();
    expect(iconButton).toHaveClass('size-11');
    expect(interactiveCard).toHaveClass(
      'active:scale-[0.98]',
      'transition-[transform,background-color,border-color]',
    );
    expect(interactiveCard).not.toHaveClass('transition-all');
  });
});
