import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  ScanBarcode,
  User as UserIcon,
  Utensils,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ChatWorkspace } from './components/ChatWorkspace';
import { VisualDiary } from './components/VisualDiary';
import { ScannerAndFoods } from './components/ScannerAndFoods';
import { GlycemiaTracker } from './components/GlycemiaTracker';
import { ProfileView } from './components/ProfileView';
import { OfflineIndicator } from './components/PWAControls';
import { useNutriData } from './hooks/useNutriData';
import type { NavTab, OpenFoodFactsProduct } from './types/nutrition';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'chat', label: 'Guida', icon: BookOpen },
  { id: 'diario', label: 'Diario', icon: Utensils },
  { id: 'scanner', label: 'Scanner', icon: ScanBarcode },
  { id: 'glicemia', label: 'Glicemia', icon: Activity },
  { id: 'profilo', label: 'Profilo', icon: UserIcon },
];

function NutriSensoShell() {
  const [activeTab, setActiveTab] = useState<NavTab>('chat');
  const [pendingProductForChat, setPendingProductForChat] = useState<OpenFoodFactsProduct | null>(
    null,
  );

  const {
    user,
    cloudSynced,
    authError,
    profile,
    meals,
    glucoseReadings,
    chatMessages,
    scannedProducts,
    loginGoogle,
    logout,
    updateProfile,
    addMeal,
    removeMeal,
    addGlucoseReading,
    addChatMessage,
    recordScannedProduct,
    exportAllUserData,
    eraseAllUserData,
  } = useNutriData();

  const handleSendProductToChat = (product: OpenFoodFactsProduct) => {
    setPendingProductForChat(product);
    setActiveTab('chat');
  };

  return (
    <div className="min-h-dvh bg-[#F8F9F7] text-[#14241B] flex flex-col">
      {/* Desktop Top Bar (Strict 3-Zone Contract) & Compact Mobile Top Bar (52px) */}
      <header className="sticky top-0 z-30 h-[52px] md:h-16 bg-[#F8F9F7]/90 backdrop-blur-md border-b border-[#E4E9E3]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className="font-editorial text-xl font-semibold tracking-tight text-[#14241B] whitespace-nowrap shrink-0"
          >
            NutriSenso
          </button>

          {/* Zone 2: Clean single-line text navigation links (Desktop) */}
          <nav
            aria-label="Navigazione principale"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-[#1E6B4B] border-[#1E6B4B]'
                      : 'text-[#526358] border-transparent hover:text-[#14241B]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => setActiveTab('profilo')}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#D4DDD3] bg-white text-xs font-semibold text-[#14241B] hover:bg-[#F2F5F1] transition-colors whitespace-nowrap shrink-0"
              >
                {(user.displayName || 'Account').split(' ')[0]}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void loginGoogle()}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#1E6B4B] text-white text-xs font-semibold hover:bg-[#17553B] transition-colors whitespace-nowrap shrink-0"
              >
                Accedi
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Responsive Content Workspace */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-10">
        {activeTab === 'chat' && (
          <ChatWorkspace
            profile={profile}
            messages={chatMessages}
            meals={meals}
            glucoseReadings={glucoseReadings}
            pendingProduct={pendingProductForChat}
            onClearPendingProduct={() => setPendingProductForChat(null)}
            onAddMessage={addChatMessage}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'diario' && (
          <VisualDiary
            profile={profile}
            meals={meals}
            onAddMeal={addMeal}
            onDeleteMeal={removeMeal}
          />
        )}

        {activeTab === 'scanner' && (
          <ScannerAndFoods
            profile={profile}
            scannedHistory={scannedProducts}
            onRecordScan={recordScannedProduct}
            onSendProductToChat={handleSendProductToChat}
            onLogProductAsMeal={addMeal}
          />
        )}

        {activeTab === 'glicemia' && (
          <GlycemiaTracker
            profile={profile}
            readings={glucoseReadings}
            meals={meals}
            onAddReading={addGlucoseReading}
            onUpdateWearableSource={async (source) => {
              await updateProfile({ ...profile, wearableSource: source });
            }}
          />
        )}

        {activeTab === 'profilo' && (
          <ProfileView
            user={user}
            cloudSynced={cloudSynced}
            authError={authError}
            profile={profile}
            onLoginGoogle={loginGoogle}
            onLogout={logout}
            onSaveProfile={updateProfile}
            onExportData={exportAllUserData}
            onEraseAllData={eraseAllUserData}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (Thumb-Zone Ergonomics, 64px height) */}
      <nav
        aria-label="Navigazione mobile"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E4E9E3] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-[#1E6B4B]' : 'text-[#627368]'
                }`}
              >
                <Icon className="w-[21px] h-[21px]" />
                <span className="text-[10px] font-semibold tracking-tight leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <NutriSensoShell />
    </ErrorBoundary>
  );
}
