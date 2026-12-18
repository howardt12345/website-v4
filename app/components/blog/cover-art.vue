<script setup lang="ts">
interface Props {
  image: string;
}

defineProps<Props>();
</script>

<template>
  <div class="blog-cover-art" aria-hidden="true">
    <img :src="image" alt="" class="blog-cover-art__img" loading="lazy" decoding="async" >
  </div>
</template>

<style scoped lang="scss">
.blog-cover-art {
  position: relative;
  width: 100%;
  overflow: hidden;

  &__img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
}
</style>
