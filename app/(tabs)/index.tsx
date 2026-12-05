import HomeCertificateEntry from '@/components/HomeCertificateEntry';
import HomeHero, { type RiskLevel } from '@/components/HomeHero';
import HomeHistoryList from '@/components/HomeHistoryList';
import HomeProgressMonitor from '@/components/HomeProgressMonitor';
import { evaluateSessionRisk } from '@/lib/equipment-check';
import { loadHistory, type HistoryRecord } from '@/lib/history';
import { loadSavedPdfs, type UploadStatus } from '@/lib/pdf-store';
import { archiveSession, shouldAutoArchive } from '@/lib/session-archive';
import { loadSession } from '@/lib/storage';
import type { Session } from '@/lib/types';
import { isVesselInfoComplete, loadVesselInfo } from '@/lib/vessel';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/**
 * 由后台风险系数 R 推导风险等级。
 * 未开始流程（无检查记录）→ none；已有检查记录 → 按 R 分级。
 */
function deriveRisk(session: Session | null, vesselFilled: boolean): RiskLevel {
  if (!session) return 'none';
  const prerequisitesComplete =
    vesselFilled &&
    !!session.formulaParams &&
    !!session.keyNodes &&
    !!session.fuelSystem;
  if (!prerequisitesComplete) return 'incomplete';
  const { rank } = evaluateSessionRisk(session);
  if (rank == null) return 'pending';
  return rank;
}

export default function HomeScreen() {
  const [savedSession, setSavedSession] = useState<Session | null>(null);
  const [vesselFilled, setVesselFilled] = useState(false);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [uploadStatus, setUploadStatus] = useState<Record<string, UploadStatus | undefined>>({});
  const [ready, setReady] = useState(false);

  // 每次回到首页都刷新 session 状态
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setReady(false);

      const refresh = async () => {
        let session = await loadSession();
        if (session && shouldAutoArchive(session)) {
          try {
            await archiveSession(session);
            session = null;
          } catch {
            // 归档失败时保留当前流程，下一次刷新继续尝试。
          }
        }
        const [vessel, records, pdfs] = await Promise.all([
          loadVesselInfo(),
          loadHistory(),
          loadSavedPdfs(),
        ]);
        if (!active) return;
        setSavedSession(session);
        setVesselFilled(isVesselInfoComplete(vessel));
        setUploadStatus(Object.fromEntries(pdfs.map((item) => [item.id, item.uploadStatus])));
        setHistory(
          [...records].sort(
            (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime(),
          ),
        );
        setReady(true);
      };

      refresh();
      const timer = setInterval(refresh, 60000);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, []),
  );

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView
        className="flex-1"
        contentContainerClassName="pb-8"
        showsVerticalScrollIndicator={false}
      >
        <HomeHero
          risk={deriveRisk(savedSession, vesselFilled)}
          hasInspection={Object.keys(savedSession?.inspections ?? {}).length > 0}
        />
        <HomeCertificateEntry />
        {ready ? (
          <HomeProgressMonitor key={savedSession?.createdAt ?? 'no-session'} />
        ) : null}
        <HomeHistoryList records={history} uploadStatus={uploadStatus} />
      </ScrollView>
    </SafeAreaView>
  );
}
