import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  HeartPulse,
  ScanBarcode,
  User as UserIcon,
  Utensils,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ChatWorkspace } from './components/ChatWorkspace';
import { VisualDiary } from './components/VisualDiary';
import { ScannerAndFoods } from './components/ScannerAndFoods';
import { GlycemiaTracker } from './components/GlycemiaTracker';
import { BloodPressureTracker } from './components/BloodPressureTracker';
import { ProfileView } from './components/ProfileView';
import { QuickOnboardingCard } from './components/QuickOnboardingCard';
import { DoctorReportModal } from './components/DoctorReportModal';
import { OfflineIndicator } from './components/PWAControls';
import { useNutriData } from './hooks/useNutriData';
import {
  computeResetWellnessState,
  computeToggledFocusState,
  getProfileCapabilities,
  type FocusModuleId,
} from './services/profileCapabilities';
import type { NavTab, OpenFoodFactsProduct } from './types/nutrition';

const LARGE_TEXT_KEY = 'nutrisenso_large_text_v1';
const HIGH_CONTRAST_KEY = 'nutrisenso_high_contrast_v1';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'chat', label: 'Guida', icon: BookOpen },
  { id: 'diario', label: 'Diario', icon: Utensils },
  { id: 'scanner', label: 'Scanner', icon: ScanBarcode },
  { id: 'glicemia', label: 'Glicemia', icon: Activity },
  { id: 'pressione', label: 'Pressione', icon: HeartPulse },
  { id: 'profilo', label: 'Profilo', icon: UserIcon },
];

function NutriSensoShell() {
  const [activeTab, setActiveTab] = useState<NavTab>('chat');
  const [showDoctorReport, setShowDoctorReport] = useState(false);
  const [pendingProductForChat, setPendingProductForChat] = useState<OpenFoodFactsProduct | null>(
    null,
  );
  const [largeText, setLargeText] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LARGE_TEXT_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [highContrast, setHighContrast] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(HIGH_CONTRAST_KEY);
      if (saved !== null) return saved === 'true';
      return window.matchMedia?.('(prefers-contrast: more)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (largeText) {
      root.classList.add('large-text');
    } else {
      root.classList.remove('large-text');
    }
    try {
      localStorage.setItem(LARGE_TEXT_KEY, String(largeText));
    } catch {
      // Ignore storage errors
    }
  }, [largeText]);

  useEffect(() => {
    const root = document.documentElement;
    if (highContrast) {
      root.classList.add('high-contrast');
    } else {
      root.classList.remove('high-contrast');
    }
    try {
      localStorage.setItem(HIGH_CONTRAST_KEY, String(highContrast));
    } catch {
      // Ignore storage errors
    }
  }, [highContrast]);

  const toggleLargeText = () => setLargeText((prev) => !prev);
  const toggleHighContrast = () => setHighContrast((prev) => !prev);

  const {
    user,
    cloudSynced,
    authError,
    profile,
    energyProfile,
    mealNutritionMap,
    meals,
    glucoseReadings,
    bloodPressureReadings,
    chatMessages,
    scannedProducts,
    onboardingCompleted,
    waterGlassesToday,
    loginGoogle,
    logout,
    updateProfile,
    updateEnergyProfile,
    completeOnboarding,
    incrementWaterGlass,
    decrementWaterGlass,
    addMeal,
    removeMeal,
    addGlucoseReading,
    removeGlucoseReading,
    addBloodPressureReading,
    removeBloodPressureReading,
    addChatMessage,
    recordScannedProduct,
    exportAllUserData,
    eraseAllUserData,
  } = useNutriData();

  const capabilities = useMemo(
    () => getProfileCapabilities(profile, energyProfile.enabled),
    [profile, energyProfile.enabled],
  );

  const bothClinicalTrackersActive =
    capabilities.showGlycemia && capabilities.showBloodPressure;

  const desktopNavItems = useMemo(
    () =>
      NAV_ITEMS.filter((item) => {
        if (item.id === 'glicemia') return capabilities.showGlycemia;
        if (item.id === 'pressione') return capabilities.showBloodPressure;
        return true;
      }),
    [capabilities.showGlycemia, capabilities.showBloodPressure],
  );

  // Mobile bottom bar stays spacious (4 or 5 buttons max):
  // when both Glicemia & Pressione are active, combines them under "Misure" with a prominent top switcher.
  const mobileNavItems = useMemo(() => {
    if (!bothClinicalTrackersActive) {
      return desktopNavItems.map((item) => ({
        key: item.id,
        label: item.label,
        icon: item.icon,
        isActive: activeTab === item.id,
        onSelect: () => setActiveTab(item.id),
      }));
    }
    return [
      {
        key: 'chat',
        label: 'Guida',
        icon: BookOpen,
        isActive: activeTab === 'chat',
        onSelect: () => setActiveTab('chat'),
      },
      {
        key: 'diario',
        label: 'Diario',
        icon: Utensils,
        isActive: activeTab === 'diario',
        onSelect: () => setActiveTab('diario'),
      },
      {
        key: 'scanner',
        label: 'Scanner',
        icon: ScanBarcode,
        isActive: activeTab === 'scanner',
        onSelect: () => setActiveTab('scanner'),
      },
      {
        key: 'misure',
        label: 'Misure',
        icon: HeartPulse,
        isActive: activeTab === 'glicemia' || activeTab === 'pressione',
        onSelect: () => {
          if (activeTab !== 'glicemia' && activeTab !== 'pressione') {
            setActiveTab('glicemia');
          }
        },
      },
      {
        key: 'profilo',
        label: 'Profilo',
        icon: UserIcon,
        isActive: activeTab === 'profilo',
        onSelect: () => setActiveTab('profilo'),
      },
    ];
  }, [activeTab, bothClinicalTrackersActive, desktopNavItems]);

  useEffect(() => {
    if (activeTab === 'glicemia' && !capabilities.showGlycemia) {
      setActiveTab(capabilities.showBloodPressure ? 'pressione' : 'chat');
    } else if (activeTab === 'pressione' && !capabilities.showBloodPressure) {
      setActiveTab(capabilities.showGlycemia ? 'glicemia' : 'chat');
    }
  }, [activeTab, capabilities.showGlycemia, capabilities.showBloodPressure]);

  const handleToggleFocusModule = async (moduleId: FocusModuleId) => {
    const { nextProfile, nextEnergy } = computeToggledFocusState(profile, energyProfile, moduleId);
    updateEnergyProfile(nextEnergy);
    await updateProfile(nextProfile);
  };

  const handleResetWellness = async () => {
    const { nextProfile, nextEnergy } = computeResetWellnessState(profile, energyProfile);
    updateEnergyProfile(nextEnergy);
    await updateProfile(nextProfile);
  };

  const handleSendProductToChat = (product: OpenFoodFactsProduct) => {
    setPendingProductForChat(product);
    setActiveTab('chat');
  };

  return (
    <div className="min-h-dvh bg-[#FAF7F2] text-[#1F2922] flex flex-col">
      {/* Warm Mediterranean Top Bar (Strict 3-Zone Contract) */}
      <header className="no-print sticky top-0 z-30 h-[54px] md:h-16 bg-[#FAF7F2]/92 backdrop-blur-md border-b border-[#E8DFD1]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className="font-editorial text-xl font-semibold tracking-tight text-[#1F2922] whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-[#C4652D]" aria-hidden="true" />
            <span>NutriSenso</span>
          </button>

          {/* Zone 2: Clean single-line text navigation links (Desktop) */}
          <nav
            aria-label="Navigazione principale"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {desktopNavItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-[#1E6B4B] border-[#1E6B4B]'
                      : 'text-[#56645B] border-transparent hover:text-[#1F2922]'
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
                className="min-h-[42px] px-3.5 py-1.5 rounded-xl border border-[#DDD3C3] bg-white text-xs font-semibold text-[#1F2922] hover:bg-[#F5EFE5] transition-colors whitespace-nowrap shrink-0"
              >
                {(user.displayName || 'Account').split(' ')[0]}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void loginGoogle()}
                className="min-h-[42px] px-4 py-1.5 rounded-xl bg-[#1E6B4B] text-white text-xs font-semibold hover:bg-[#17553B] transition-colors whitespace-nowrap shrink-0"
              >
                Accedi
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Responsive Content Workspace */}
      <main
        className={`flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-10 ${
          showDoctorReport ? 'no-print' : ''
        }`}
      >
        {/* Convenient Segmented Switcher when both Glicemia and Pressione are active */}
        {bothClinicalTrackersActive && (activeTab === 'glicemia' || activeTab === 'pressione') && (
          <div className="mb-5 inline-flex p-1 bg-[#EFE8DC] rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('glicemia')}
              className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                activeTab === 'glicemia'
                  ? 'bg-white text-[#14241B] shadow-xs'
                  : 'text-[#526358] hover:text-[#14241B]'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>Glicemia</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pressione')}
              className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                activeTab === 'pressione'
                  ? 'bg-white text-[#14241B] shadow-xs'
                  : 'text-[#526358] hover:text-[#14241B]'
              }`}
            >
              <HeartPulse className="w-4 h-4" />
              <span>Pressione</span>
            </button>
          </div>
        )}

        {activeTab === 'chat' && (
          <div className="space-y-5">
            {!onboardingCompleted && (
              <QuickOnboardingCard
                profile={profile}
                energyProfile={energyProfile}
                onToggleFocusModule={handleToggleFocusModule}
                onResetWellness={handleResetWellness}
                onSaveProfile={updateProfile}
                onComplete={completeOnboarding}
              />
            )}
            <ChatWorkspace
              profile={profile}
              energyProfile={energyProfile}
              mealNutritionMap={mealNutritionMap}
              messages={chatMessages}
              meals={meals}
              glucoseReadings={glucoseReadings}
              bloodPressureReadings={bloodPressureReadings}
              waterGlassesToday={waterGlassesToday}
              pendingProduct={pendingProductForChat}
              largeText={largeText}
              onToggleLargeText={toggleLargeText}
              onToggleFocusModule={handleToggleFocusModule}
              onResetWellness={handleResetWellness}
              onIncrementWater={incrementWaterGlass}
              onDecrementWater={decrementWaterGlass}
              onOpenDoctorReport={() => setShowDoctorReport(true)}
              onClearPendingProduct={() => setPendingProductForChat(null)}
              onAddMessage={addChatMessage}
              onNavigate={setActiveTab}
            />
          </div>
        )}

        {activeTab === 'diario' && (
          <VisualDiary
            profile={profile}
            energyProfile={energyProfile}
            mealNutritionMap={mealNutritionMap}
            meals={meals}
            onAddMeal={addMeal}
            onDeleteMeal={removeMeal}
            onOpenProfile={() => setActiveTab('profilo')}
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

        {activeTab === 'glicemia' && capabilities.showGlycemia && (
          <GlycemiaTracker
            profile={profile}
            readings={glucoseReadings}
            meals={meals}
            onAddReading={addGlucoseReading}
            onDeleteReading={removeGlucoseReading}
            onUpdateWearableSource={async (source) => {
              await updateProfile({ ...profile, wearableSource: source });
            }}
            onOpenDoctorReport={() => setShowDoctorReport(true)}
          />
        )}

        {activeTab === 'pressione' && capabilities.showBloodPressure && (
          <BloodPressureTracker
            readings={bloodPressureReadings}
            onAddReading={addBloodPressureReading}
            onDeleteReading={removeBloodPressureReading}
            onOpenDoctorReport={() => setShowDoctorReport(true)}
          />
        )}

        {activeTab === 'profilo' && (
          <ProfileView
            user={user}
            cloudSynced={cloudSynced}
            authError={authError}
            profile={profile}
            energyProfile={energyProfile}
            largeText={largeText}
            onToggleLargeText={toggleLargeText}
            highContrast={highContrast}
            onToggleHighContrast={toggleHighContrast}
            onToggleFocusModule={handleToggleFocusModule}
            onResetWellness={handleResetWellness}
            onLoginGoogle={loginGoogle}
            onLogout={logout}
            onSaveProfile={updateProfile}
            onUpdateEnergyProfile={updateEnergyProfile}
            onOpenDoctorReport={() => setShowDoctorReport(true)}
            onExportData={exportAllUserData}
            onEraseAllData={eraseAllUserData}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (Always spacious: 4 or 5 tabs max) */}
      <nav
        aria-label="Navigazione mobile"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FFFDF9]/95 backdrop-blur-md border-t border-[#E8DFD1] pb-safe"
      >
        <div
          className={`grid h-16 items-center ${
            mobileNavItems.length === 4 ? 'grid-cols-4' : 'grid-cols-5'
          }`}
        >
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={item.onSelect}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  item.isActive ? 'text-[#1E6B4B]' : 'text-[#66736A]'
                }`}
              >
                <Icon className="w-[22px] h-[22px]" />
                <span className="text-[11px] font-semibold tracking-tight leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {showDoctorReport && (
        <DoctorReportModal
          profile={profile}
          energyProfile={energyProfile}
          mealNutritionMap={mealNutritionMap}
          meals={meals}
          glucoseReadings={glucoseReadings}
          bloodPressureReadings={bloodPressureReadings}
          onClose={() => setShowDoctorReport(false)}
        />
      )}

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
