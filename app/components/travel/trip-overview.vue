<script setup lang="ts">
import type { TravelTrip, TravelDay, TripOverviewDay, TravelTimelineEntry } from '~/types/travel';
import { formatDayLabel, dayTitle, dayUniqueIso3s, visiblePlaces } from '~/composables/travel';
import { useTravelStore } from '~/store/travel.store';
import { usei18n } from '~/store/i18n.store';

interface Props {
  trip?: TravelTrip;
  days: TripOverviewDay[];
}

const props = defineProps<Props>();
const emit = defineEmits<{ 'pick-day': [idx: number] }>();

const { cityById, countryByIso3 } = useTravelStore();
const { currentLanguage } = storeToRefs(usei18n());

const dayCountryLabel = (day: TravelDay): string =>
  dayUniqueIso3s(day)
    .map((iso3) => countryByIso3(iso3)?.name ?? iso3)
    .join(' → ');

const timelineEntries = computed<TravelTimelineEntry[]>(() =>
  props.days.map((item) => {
    const photographed = new Set(item.photos.map((p) => p.placeName));
    const dayPlaces = visiblePlaces(item.day);
    const alsoVisited = dayPlaces
      .filter((p) => !photographed.has(p.name))
      .map((p) => p.name);

    return {
      key: item.day.date,
      eyebrow: '',
      title: dayTitle(item.day, cityById),
      titleSub: dayCountryLabel(item.day),
      dividerBefore: formatDayLabel(item.day.date, currentLanguage.value),
      photos: item.photos.map((e) => ({
        url: e.photo.url,
        large: e.photo.largeUrl,
        alt: e.photo.alt ?? e.photo.title ?? e.placeName,
        label: e.placeName,
        title: e.photo.title,
        caption: e.photo.caption,
        tags: e.photo.tags,
      })),
      onClick: () => emit('pick-day', item.dayIndex),
      noPhotoPlaces: item.photos.length === 0 ? dayPlaces.map((p) => p.name) : undefined,
      alsoVisited: item.photos.length > 0 && alsoVisited.length > 0 ? alsoVisited : undefined,
    };
  }),
);
</script>

<template>
  <div class="trip-overview">
    <h2 class="trip-overview__title">{{ $t('All photos') }}</h2>
    <TravelTimeline :entries="timelineEntries" :empty-text="$t('No photos for this trip yet.')" />
  </div>
</template>

<style scoped lang="scss">
.trip-overview {
  margin-top: rem(8);
}

.trip-overview__title {
  font-size: rem(28);
  line-height: 1.1;
  letter-spacing: -0.02em;
  font-weight: 500;
  color: $text;
  margin: 0 0 rem(28);
}
</style>
