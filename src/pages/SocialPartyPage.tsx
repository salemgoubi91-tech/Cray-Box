import React, { useMemo, useState } from 'react';
import {
  Check,
  Mic,
  MicOff,
  Play,
  QrCode,
  Send,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { QrCodeSvg } from '../components/auth/QrCodeSvg';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  DirectionalIcon,
  Input,
  Modal,
} from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useOnboardingStore } from '../state/onboardingStore';
import {
  filterPartyMessage,
  FriendStatusGroup,
  SocialFriend,
  useStage4Store,
} from '../state/stage4Store';

interface SocialPartyPageProps {
  onJoinExperience: () => void;
}

const STATUS_ORDER: FriendStatusGroup[] = ['inGame', 'online', 'request', 'offline'];

export function SocialPartyPage({ onJoinExperience }: SocialPartyPageProps) {
  const { locale, t } = useI18n();
  const account = useOnboardingStore((s) => s.account);
  const ageBracket = account?.ageBracket ?? '13-17';

  const friends = useStage4Store((s) => s.friends);
  const partyMemberIds = useStage4Store((s) => s.partyMemberIds);
  const partyVoiceEnabled = useStage4Store((s) => s.partyVoiceEnabled);
  const partyMessages = useStage4Store((s) => s.partyMessages);
  const sendFriendRequest = useStage4Store((s) => s.sendFriendRequest);
  const acceptFriendRequest = useStage4Store((s) => s.acceptFriendRequest);
  const declineFriendRequest = useStage4Store((s) => s.declineFriendRequest);
  const toggleTrustedFriend = useStage4Store((s) => s.toggleTrustedFriend);
  const inviteToParty = useStage4Store((s) => s.inviteToParty);
  const removeFromParty = useStage4Store((s) => s.removeFromParty);
  const togglePartyVoice = useStage4Store((s) => s.togglePartyVoice);
  const addPartyMessage = useStage4Store((s) => s.addPartyMessage);

  const [addInput, setAddInput] = useState('');
  const [addNotice, setAddNotice] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const [partyNotice, setPartyNotice] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const map: Record<FriendStatusGroup, SocialFriend[]> = {
      inGame: [],
      online: [],
      request: [],
      offline: [],
    };
    for (const f of friends) {
      map[f.status].push(f);
    }
    return map;
  }, [friends]);

  const partyMembers = useMemo(
    () =>
      partyMemberIds
        .map((id) => friends.find((f) => f.id === id))
        .filter((f): f is SocialFriend => Boolean(f)),
    [partyMemberIds, friends],
  );

  // Age-based chat and voice rules
  const isUnder9 = ageBracket === '5-8';
  const isAge9to12 = ageBracket === '9-12';
  const voiceAllowed = ageBracket === '13-17' || ageBracket === '18+';
  const hasTrustedInParty = partyMembers.some((m) => m.trusted);
  const chatDisabled = isUnder9 || (isAge9to12 && !hasTrustedInParty);

  const handleAddFriend = (event: React.FormEvent) => {
    event.preventDefault();
    if (!addInput.trim()) return;
    const result = sendFriendRequest(addInput);
    if (result === 'sent') {
      setAddNotice({ kind: 'ok', text: t('social.requestSent') });
      setAddInput('');
    } else {
      setAddNotice({ kind: 'warn', text: t('social.alreadyFriend') });
    }
  };

  const handleInvite = (friendId: string) => {
    const ok = inviteToParty(friendId);
    if (!ok) {
      setPartyNotice(t('social.partyFull'));
    } else {
      setPartyNotice(null);
    }
  };

  const handleSendChat = (event: React.FormEvent) => {
    event.preventDefault();
    if (chatDisabled) return;
    const res = filterPartyMessage(chatInput, isAge9to12);
    if (!res.allowed) {
      if (res.wasFiltered) {
        setChatError(t('social.chatMessageBlocked'));
      }
      return;
    }
    setChatError(res.wasFiltered ? t('social.chatMessageBlocked') : null);
    addPartyMessage(account?.username || (locale === 'ar' ? 'زائر' : 'guest'), res.sanitized, res.wasFiltered);
    setChatInput('');
  };

  const groupLabels: Record<FriendStatusGroup, string> = {
    inGame: t('social.groupInGame'),
    online: t('social.groupOnline'),
    request: t('social.groupRequests'),
    offline: t('social.groupOffline'),
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 text-start">
        <div>
          <h1 className="cb-heading-lg text-[var(--cb-text-primary)]">{t('social.title')}</h1>
          <p className="cb-body-sm text-[var(--cb-text-secondary)] mt-1">
            {t('social.subtitle')}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => setQrOpen(true)}
          startIcon={<QrCode size={16} aria-hidden="true" />}
        >
          {t('social.showQrBtn')}
        </Button>
      </div>

      {/* Add Friend Bar */}
      <Card className="p-4">
        <form onSubmit={handleAddFriend} className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
          <div className="flex-1">
            <Input
              label={t('social.addFriendTitle')}
              placeholder={t('social.addPlaceholder')}
              value={addInput}
              onChange={(e) => setAddInput(e.target.value)}
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            startIcon={<UserPlus size={16} aria-hidden="true" />}
          >
            {t('social.sendRequest')}
          </Button>
        </form>
        {addNotice && (
          <p
            className={`cb-caption mt-2 text-start ${
              addNotice.kind === 'ok' ? 'text-[var(--cb-success)]' : 'text-[var(--cb-warning)]'
            }`}
          >
            {addNotice.text}
          </p>
        )}
      </Card>

      {/* Main Split: Friends List + Party & Age-Gated Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Friends List ordered by status */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {STATUS_ORDER.map((group) => {
            const list = grouped[group];
            if (list.length === 0) return null;
            return (
              <Card key={group}>
                <CardHeader
                  title={`${groupLabels[group]} · ${list.length}`}
                  className="py-3"
                />
                <div className="divide-y divide-[var(--cb-border)]">
                  {list.map((friend) => {
                    const name = locale === 'ar' ? friend.displayNameAr : friend.displayNameEn;
                    const playingTitle =
                      locale === 'ar' ? friend.playingExperienceAr : friend.playingExperienceEn;
                    const inParty = partyMemberIds.includes(friend.id);

                    return (
                      <div
                        key={friend.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-start"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-subtle)] cb-heading-sm text-[var(--cb-link)] shrink-0">
                            {name.slice(0, 1)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="cb-body-sm font-semibold text-[var(--cb-text-primary)] truncate">
                                {name}
                              </span>
                              <span dir="ltr" className="cb-caption text-[var(--cb-text-muted)]">
                                @{friend.username}
                              </span>
                              {friend.trusted && (
                                <Badge
                                  variant="cyan"
                                  icon={<ShieldCheck size={12} aria-hidden="true" />}
                                >
                                  {t('social.trustedBadge')}
                                </Badge>
                              )}
                            </div>
                            {playingTitle && (
                              <p className="cb-caption text-[var(--cb-text-secondary)] truncate">
                                {playingTitle}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {group === 'request' ? (
                            <>
                              <Button
                                variant="primary"
                                onClick={() => acceptFriendRequest(friend.id)}
                                startIcon={<Check size={15} aria-hidden="true" />}
                              >
                                {t('social.accept')}
                              </Button>
                              <Button
                                variant="ghost"
                                onClick={() => declineFriendRequest(friend.id)}
                                startIcon={<X size={15} aria-hidden="true" />}
                              >
                                {t('social.decline')}
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                variant="ghost"
                                onClick={() => toggleTrustedFriend(friend.id)}
                              >
                                {friend.trusted
                                  ? t('social.unmarkTrusted')
                                  : t('social.markTrusted')}
                              </Button>
                              {group === 'inGame' && (
                                <Button
                                  variant="outline"
                                  onClick={onJoinExperience}
                                  startIcon={
                                    <DirectionalIcon icon={Play} size={14} mirrorInRtl={false} />
                                  }
                                >
                                  {t('social.joinFriend')}
                                </Button>
                              )}
                              <Button
                                variant={inParty ? 'secondary' : 'outline'}
                                onClick={() =>
                                  inParty ? removeFromParty(friend.id) : handleInvite(friend.id)
                                }
                              >
                                {inParty ? t('social.inParty') : t('social.inviteToParty')}
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>

        {/* Party Panel (Up to 6 players) + Age-Gated Chat */}
        <Card className="lg:col-span-5">
          <CardHeader
            title={`${t('social.partyTitle')} (${partyMembers.length + 1}/6)`}
            subtitle={t('social.partyCapacity')}
            action={
              <Button
                variant={partyVoiceEnabled && voiceAllowed ? 'secondary' : 'outline'}
                disabled={!voiceAllowed}
                disabledReason={t('social.voiceDisabledUnder13')}
                onClick={togglePartyVoice}
                startIcon={
                  partyVoiceEnabled && voiceAllowed ? (
                    <Mic size={15} aria-hidden="true" />
                  ) : (
                    <MicOff size={15} aria-hidden="true" />
                  )
                }
              >
                {partyVoiceEnabled && voiceAllowed ? t('social.voiceOn') : t('social.voiceOff')}
              </Button>
            }
          />
          <CardContent className="flex flex-col gap-4 text-start">
            {!voiceAllowed && (
              <p className="cb-caption text-[var(--cb-text-muted)]">
                {t('social.voiceDisabledUnder13')}
              </p>
            )}

            {/* Members */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-subtle)]/60 px-3 py-2">
                <div className="flex items-center gap-2">
                  <Users size={15} className="text-[var(--cb-link)]" aria-hidden="true" />
                  <span dir="ltr" className="cb-body-sm font-semibold text-[var(--cb-text-primary)]">
                    @{account?.username || (locale === 'ar' ? 'زائر' : 'guest')}
                  </span>
                </div>
                <Badge variant="neutral">{t(`safety.ageBrackets.${ageBracket}`)}</Badge>
              </div>

              {partyMembers.length === 0 ? (
                <p className="cb-caption text-[var(--cb-text-muted)] py-1">
                  {t('social.partyEmpty')}
                </p>
              ) : (
                partyMembers.map((member) => {
                  const name = locale === 'ar' ? member.displayNameAr : member.displayNameEn;
                  return (
                    <div
                      key={member.id}
                      className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-canvas)] px-3 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="cb-body-sm font-medium text-[var(--cb-text-primary)] truncate">
                          {name}
                        </span>
                        {member.trusted && (
                          <Badge variant="cyan">{t('social.trustedBadge')}</Badge>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromParty(member.id)}
                        aria-label={t('social.partyLeave')}
                        className="cb-focus-ring inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--cb-text-muted)] hover:bg-[var(--cb-subtle)] hover:text-[var(--cb-error)] cursor-pointer"
                      >
                        <UserMinus size={15} aria-hidden="true" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {partyNotice && (
              <p className="cb-caption text-[var(--cb-warning)]">{partyNotice}</p>
            )}

            <Button
              variant="primary"
              fullWidth
              onClick={onJoinExperience}
              startIcon={<DirectionalIcon icon={Play} size={16} mirrorInRtl={false} />}
            >
              {t('social.partyLaunch')}
            </Button>

            {/* Age-Gated Party Chat */}
            <div className="border-t border-[var(--cb-border)] pt-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="cb-heading-sm text-[var(--cb-text-primary)]">
                  {t('social.chatTitle')}
                </h4>
                <Badge variant={chatDisabled ? 'warning' : 'success'}>
                  {t(`safety.ageBrackets.${ageBracket}`)}
                </Badge>
              </div>

              <p className="cb-caption text-[var(--cb-text-secondary)]">
                {isUnder9
                  ? t('social.chatBlockedUnder9')
                  : isAge9to12
                    ? hasTrustedInParty
                      ? t('social.chatFilteredNotice')
                      : t('social.chatTrustedOnlyHint')
                    : ageBracket === '13-17'
                      ? t('social.chatAgeRule13')
                      : t('social.chatAgeRule18')}
              </p>

              {!isUnder9 && (
                <>
                  <div className="max-h-[180px] overflow-y-auto flex flex-col gap-2 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-canvas)] p-3">
                    {partyMessages.map((msg) => (
                      <div key={msg.id} className="flex flex-col gap-0.5 text-start">
                        <div className="flex items-center justify-between gap-2">
                          <span dir="ltr" className="cb-caption font-semibold text-[var(--cb-link)]">
                            @{msg.sender}
                          </span>
                          <span className="cb-caption text-[var(--cb-text-muted)] tabular-nums">
                            {msg.time}
                          </span>
                        </div>
                        <p className="cb-body-sm text-[var(--cb-text-primary)]">{msg.text}</p>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleSendChat} className="flex items-center gap-2">
                    <div className="flex-1">
                      <Input
                        placeholder={t('social.chatPlaceholder')}
                        value={chatInput}
                        disabled={chatDisabled}
                        onChange={(e) => setChatInput(e.target.value)}
                      />
                    </div>
                    <Button
                      type="submit"
                      variant="secondary"
                      disabled={chatDisabled || !chatInput.trim()}
                      disabledReason={
                        isAge9to12 && !hasTrustedInParty
                          ? t('social.chatTrustedOnlyHint')
                          : undefined
                      }
                      startIcon={<DirectionalIcon icon={Send} size={15} mirrorInRtl />}
                    >
                      {t('social.chatSend')}
                    </Button>
                  </form>

                  {chatError && (
                    <p className="cb-caption text-[var(--cb-error)]">{chatError}</p>
                  )}
                </>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Friend QR Modal */}
      <Modal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        title={t('social.qrModalTitle')}
        footer={
          <Button variant="ghost" onClick={() => setQrOpen(false)}>
            {t('controls.close')}
          </Button>
        }
      >
        <div className="flex flex-col items-center gap-4 text-center py-2">
          <QrCodeSvg
            value={`craybox://friend/${account?.username ?? 'guest'}`}
            size={180}
            label={t('social.qrModalTitle')}
          />
          <div className="cb-heading-sm text-[var(--cb-text-primary)]" dir="ltr">
            {account?.username ? `@${account.username}` : t('social.guestLabel')}
          </div>
          <p className="cb-body-sm text-[var(--cb-text-secondary)] max-w-[34ch]">
            {t('social.qrModalDesc')}
          </p>
        </div>
      </Modal>
    </div>
  );
}
