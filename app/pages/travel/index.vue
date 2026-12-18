<script setup lang="ts">
import type { CityLocation } from '~/types/travel';
import { formatTripRange, formatDayLabel } from '~/composables/travel';
import { usei18n } from '~/store/i18n.store';
import { useTravelStore } from '~/store/travel.store';
import { usePhotoItems } from '~/composables/photos';
import { useMediaQueries } from '~/composables/media-queries';

definePageMeta({ layout: 'default' });

const travelStore = useTravelStore();

const { allPhotos, error: photosError, refresh: refreshPhotos } = usePhotoItems();
watchEffect(() => travelStore.setPhotos(allPhotos.value));

await travelStore.hydrate();

const {
  view,
  focusCountry,
  focusTrip,
  activeDay,
  mapMode,
  mapProps,
  railProps,
  statsBarProps,
  dayViewProps,
  tripOverviewProps,
  cityViewProps,
  citiesOverviewProps,
  loadError,
} = storeToRefs(travelStore);

const { navWorld, navCountry, navCity, navTripDayCity, navTrip, pickDay, pickStop, countryByIso3, cityById, reload } = travelStore;

const retryLoad = () => {
  reload();
  refreshPhotos();
};

const handleCityClick = (loc: { country: string; city: string }) => {
  if (view.value === 'trip' && activeDay.value) {
    navTripDayCity(activeDay.value.date, loc.country, loc.city);
  } else {
    navCity(loc.country, loc.city);
  }
};

const hoveredCity = ref<CityLocation | null>(null);
const hoveredCityPin = computed(() => {
  if (!hoveredCity.value) return null;
  const city = cityById(hoveredCity.value.country, hoveredCity.value.city);
  return city ? { lon: city.lon, lat: city.lat, name: city.name } : null;
});
watch(view, () => { hoveredCity.value = null; });

const pickCountryFilter = (iso3: string | null) => (iso3 ? navCountry(iso3) : navWorld());

const i18n = usei18n();
const { currentLanguage } = storeToRefs(i18n);
const { t } = i18n;

const pageTitle = (): string => {
  if (view.value === 'trip' && focusTrip.value) {
    return activeDay.value
      ? `${formatDayLabel(activeDay.value.date, currentLanguage.value)} — ${focusTrip.value.title} · Travel · Howard Tseng`
      : `${focusTrip.value.title} · Travel · Howard Tseng`;
  }
  if (cityViewProps.value) return `${cityViewProps.value.city.name} · Travel · Howard Tseng`;
  if (focusCountry.value) return `${focusCountry.value.name} · Travel · Howard Tseng`;
  return 'Travel · Howard Tseng';
};
const pageDescription = (): string =>
  focusTrip.value?.excerpt ?? 'An interactive log of countries, cities, and places visited.';
const pageImage = computed<string | undefined>(() => {
  const dayEntry = activeDay.value
    ? tripOverviewProps.value.days.find((d) => d.day.date === activeDay.value!.date)
    : undefined;
  if (dayEntry?.photos[0]) return dayEntry.photos[0].photo.url;
  for (const d of tripOverviewProps.value.days) {
    if (d.photos[0]) return d.photos[0].photo.url;
  }
  return undefined;
});

const siteUrl = useRuntimeConfig().public.siteUrl as string;

useSeoMeta({
  title: pageTitle,
  description: pageDescription,
  ogTitle: pageTitle,
  ogDescription: pageDescription,
  ogType: 'website',
  ogImage: () => {
    if (!siteUrl) return undefined;
    return pageImage.value ? `${siteUrl}${pageImage.value}` : `${siteUrl}/images/og-default.jpg`;
  },
});

const headerTitle = computed(() => {
  if (view.value === 'trip' && focusTrip.value) return focusTrip.value.title;
  if (view.value === 'country' && focusCountry.value) return focusCountry.value.name;
  return t('Travel');
});
const headerKey = computed(() => `${view.value}/${focusTrip.value?.stem ?? ''}/${focusCountry.value?.iso3 ?? ''}`);

const tripCountryPairs = computed(() =>
  (focusTrip.value?.countries ?? []).map((iso3) => ({ iso3, name: countryByIso3(iso3)?.name ?? iso3 })),
);

const { isNarrow } = useMediaQueries();

const railCollapsed = ref(false);
watch(isNarrow, (narrow) => {
  if (narrow) railCollapsed.value = false;
});

const stageClass = computed(() => ({
  'travel-stage--collapsed': railCollapsed.value,
}));

const contentRef = ref<HTMLElement | null>(null);
let mounted = false;
onMounted(() => nextTick(() => { mounted = true; }));
watch(
  () => activeDay.value?.date,
  async (date) => {
    if (!mounted || !date) return;
    await nextTick();
    if (!contentRef.value) return;
    const prefersReducedMotion = import.meta.client && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    contentRef.value.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
    contentRef.value.focus({ preventScroll: true });
  },
);
</script>

<template>
  <div class="travel-page content-container">
    <TravelBreadcrumb
      :country="focusCountry"
      :trip="focusTrip"
      :city-name="cityViewProps?.city.name"
      :trip-countries="tripCountryPairs"
      @nav-world="navWorld"
      @nav-country="navCountry"
    />

    <div class="travel-page__header">
      <Transition name="view-fade">
        <div :key="headerKey">
          <h1 class="travel-page__title">{{ headerTitle }}</h1>
          <div class="travel-page__meta">
            <span v-if="view === 'trip' && focusTrip">{{ formatTripRange(focusTrip, currentLanguage) }}</span>
            <TravelStatsBar v-bind="statsBarProps" />
          </div>
          <template v-if="view === 'trip' && focusTrip">
            <p class="travel-page__subtitle">{{ focusTrip.excerpt }}</p>
            <NuxtLink
              v-if="focusTrip.blogSlug"
              :to="`/blog/${focusTrip.blogSlug}`"
              class="travel-page__writeup"
            >
              {{ $t('Read trip writeup') }} →
            </NuxtLink>
          </template>
        </div>
      </Transition>
    </div>

    <p class="sr-only">
      {{ t('The map is interactive with a mouse; all destinations are also reachable from the timeline and city lists below.') }}
    </p>

    <CommonRetryPanel
      v-if="loadError || photosError"
      class="travel-page__error"
      :message="$t('Could not load travel data.')"
      @retry="retryLoad"
    />

    <div v-if="!loadError && !photosError" class="travel-stage" :class="stageClass">
      <div class="travel-stage__map">
        <ClientOnly>
          <LazyTravelMap
            v-bind="mapProps"
            :highlighted-city="hoveredCityPin"
            @country-click="navCountry"
            @place-click="pickStop"
            @city-click="handleCityClick"
            @city-hover="hoveredCity = $event"
          />
          <template #fallback>
            <div class="travel-stage__map-fallback" aria-hidden="true">
              <v-skeleton-loader type="image" height="100%" />
            </div>
          </template>
        </ClientOnly>

        <v-btn-toggle
          v-model="mapMode"
          class="travel-stage__controls"
          mandatory
          density="compact"
          variant="text"
        >
          <v-btn value="flat" size="small">{{ $t('Flat') }}</v-btn>
          <v-btn value="globe" size="small">{{ $t('Globe') }}</v-btn>
        </v-btn-toggle>
      </div>

      <TravelSideRail
        v-bind="railProps"
        v-model:collapsed="railCollapsed"
        @pick-trip="navTrip"
        @pick-day="pickDay"
      />
    </div>

    <div v-if="!loadError && !photosError" ref="contentRef" class="travel-page__content" tabindex="-1">
      <Transition name="view-fade">
        <TravelDayView
          v-if="dayViewProps"
          :key="`day/${dayViewProps.day.date}`"
          v-bind="dayViewProps"
          @update:active-place="pickStop"
          @city-click="handleCityClick"
        />
        <TravelTripOverview
          v-else-if="view === 'trip' && focusTrip"
          :key="`trip/${focusTrip.stem}`"
          v-bind="tripOverviewProps"
          @pick-day="pickDay"
        />
        <TravelCityView
          v-else-if="cityViewProps"
          :key="`city/${cityViewProps.city.id}`"
          v-bind="cityViewProps"
        />
        <TravelCitiesOverview
          v-else-if="citiesOverviewProps"
          key="cities"
          v-bind="citiesOverviewProps"
          :highlighted-city="hoveredCity"
          @city-click="navCity"
          @country-pick="pickCountryFilter"
          @city-hover="hoveredCity = $event"
        />
      </Transition>
    </div>
  </div>
</template>

<style scoped lang="scss">
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.travel-page {
  padding-top: rem(20);

  &__header {
    position: relative;
    margin-bottom: rem(24);
  }

  &__title {
    font-size: clamp(#{rem(44)}, 6vw, #{rem(68)});
    line-height: 1.02;
    letter-spacing: -0.025em;
    font-weight: 300;
    color: $text;
    margin: 0;
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    margin-top: rem(12);
    font-size: rem(15);
    color: $text-secondary;

    > * + *::before {
      content: '·';
      margin: 0 rem(8);
    }
  }

  &__subtitle {
    color: $text-secondary;
    margin-top: rem(14);
    font-size: rem(16);
    line-height: 1.6;
    margin-bottom: 0;
  }

  &__writeup {
    display: inline-block;
    margin-top: rem(8);
    font-size: rem(14);
    color: $accent-text;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  &__content {
    position: relative;
    outline: none;
  }

  &__error {
    margin-bottom: rem(32);
  }
}

.view-fade-enter-active,
.view-fade-leave-active {
  transition: opacity 0.18s ease;
}

.view-fade-leave-active {
  position: absolute;
  inset: 0 0 auto;
}

.view-fade-enter-from,
.view-fade-leave-to {
  opacity: 0;
}

.travel-stage {
  display: grid;
  grid-template-columns: 1fr rem(300);
  gap: rem(12);
  height: clamp(#{rem(600)}, calc(100vh - #{rem(360)}), #{rem(900)});
  margin-bottom: rem(32);

  @media (min-width: 961px) {
    &--collapsed {
      grid-template-columns: 1fr rem(44);
    }
  }

  @media (max-width: 960px) {
    grid-template-columns: 1fr;
    height: auto;
  }
}

.travel-stage__map {
  position: relative;
  height: 100%;
  border-radius: rem(8);
  overflow: hidden;
  background: rgb(var(--v-theme-surface));

  @media (max-width: 960px) {
    height: rem(300);
  }
}

.travel-stage__map-fallback {
  position: absolute;
  inset: 0;

  :deep(.v-skeleton-loader__image) {
    height: 100%;
    border-radius: 0;
  }
}

.travel-stage__controls {
  position: absolute;
  top: rem(14);
  right: rem(14);
  background: rgb(var(--v-theme-surface));
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: rem(8);
  overflow: hidden;
}
</style>
