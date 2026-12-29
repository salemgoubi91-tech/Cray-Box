import React, { useState } from 'react';
import { Check, Coins, Sparkles } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { usePlatformCatalogStore } from '../../state/platformCatalogStore';
import { Badge, Button, Modal } from '../ui';

interface WalletAndPlusModalProps {
  open: boolean;
  onClose: () => void;
}

const COIN_PACKAGES = [
  { id: 'pkg-400', coins: 400, priceLabel: '$4.99' },
  { id: 'pkg-800', coins: 800, priceLabel: '$9.99' },
  { id: 'pkg-1700', coins: 1700, priceLabel: '$19.99' },
  { id: 'pkg-4500', coins: 4500, priceLabel: '$49.99' },
];

export function WalletAndPlusModal({ open, onClose }: WalletAndPlusModalProps) {
  const { t } = useI18n();
  const coins = usePlatformCatalogStore((s) => s.coins);
  const hasPlus = usePlatformCatalogStore((s) => s.hasPlus);
  const buyCoinsPackage = usePlatformCatalogStore((s) => s.buyCoinsPackage);
  const togglePlus = usePlatformCatalogStore((s) => s.togglePlus);

  const [notice, setNotice] = useState(false);

  const handleBuy = (amount: number) => {
    buyCoinsPackage(amount);
    setNotice(true);
    window.setTimeout(() => setNotice(false), 1800);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('wallet.title')}
      maxWidthClass="max-w-[540px]"
      footer={
        <Button variant="ghost" onClick={onClose}>
          {t('controls.close')}
        </Button>
      }
    >
      <div className="flex flex-col gap-5 text-start">
        {/* Current Balance */}
        <div className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-subtle)]/60 px-4 py-3">
          <span className="cb-body-sm text-[var(--cb-text-secondary)]">
            {t('wallet.currentBalance')}
          </span>
          <span className="cb-heading-md inline-flex items-center gap-2 font-bold text-[var(--cb-text-primary)] tabular-nums">
            <Coins size={18} className="text-[var(--cb-warning)]" aria-hidden="true" />
            <span>{coins.toLocaleString()}</span>
          </span>
        </div>

        {/* CRAY BOX Plus Card */}
        <div className="flex flex-col gap-3 rounded-[10px] border border-[var(--cb-border)] bg-[var(--cb-surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles size={17} className="text-[var(--cb-accent-cyan)]" aria-hidden="true" />
              <h4 className="cb-heading-sm text-[var(--cb-text-primary)]">
                {t('wallet.plusTitle')}
              </h4>
            </div>
            <Badge variant={hasPlus ? 'cyan' : 'neutral'}>
              {hasPlus ? t('wallet.plusActive') : t('wallet.plusInactive')}
            </Badge>
          </div>

          <ul className="flex flex-col gap-1.5 cb-body-sm text-[var(--cb-text-secondary)]">
            {[
              t('wallet.plusPerkDiscount'),
              t('wallet.plusPerkServer'),
              t('wallet.plusPerkTransfer'),
              t('wallet.plusPerkBadge'),
            ].map((perk) => (
              <li key={perk} className="flex items-center gap-2">
                <Check size={14} className="text-[var(--cb-success)] shrink-0" aria-hidden="true" />
                <span>{perk}</span>
              </li>
            ))}
          </ul>

          <Button variant={hasPlus ? 'outline' : 'primary'} fullWidth onClick={togglePlus}>
            {hasPlus ? t('wallet.cancelPlus') : t('wallet.subscribePlus')}
          </Button>
        </div>

        {/* Coin Packages */}
        <div className="flex flex-col gap-2.5">
          <h4 className="cb-heading-sm text-[var(--cb-text-primary)]">
            {t('wallet.packagesTitle')}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {COIN_PACKAGES.map((pkg) => (
              <div
                key={pkg.id}
                className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-canvas)] px-3.5 py-2.5"
              >
                <div className="flex flex-col">
                  <span className="cb-heading-sm text-[var(--cb-text-primary)] tabular-nums">
                    {pkg.coins.toLocaleString()} Coins
                  </span>
                  <span dir="ltr" className="cb-caption text-[var(--cb-text-muted)] tabular-nums">
                    {pkg.priceLabel}
                  </span>
                </div>
                <Button variant="outline" onClick={() => handleBuy(pkg.coins)}>
                  {t('wallet.buyPackage')}
                </Button>
              </div>
            ))}
          </div>
          {notice && (
            <p className="cb-body-sm text-[var(--cb-success)]">{t('wallet.purchasedMsg')}</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
