<script setup>
// Publicidad de la plataforma: así CharityBox es gratis para las instituciones.
defineProps({ ad: { type: Object, default: null }, compact: Boolean })
</script>

<template>
  <a
    v-if="ad?.enabled"
    :href="ad.url"
    target="_blank"
    rel="noopener sponsored"
    class="group block rounded-2xl bg-gradient-to-r from-stone-900 to-stone-800 text-white ring-1 ring-stone-700 transition hover:to-stone-700"
    :class="compact ? 'p-3' : 'p-5'"
  >
    <div class="flex items-center gap-4">
      <div class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-400 font-black text-stone-900">M</div>
      <div class="min-w-0 flex-1">
        <p class="text-[10px] font-semibold uppercase tracking-widest text-amber-300">Publicidad · {{ ad.brand }}</p>
        <p class="truncate text-sm font-semibold" :class="compact ? '' : 'sm:text-base'">{{ ad.headline }}</p>
      </div>
      <span class="hidden shrink-0 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold group-hover:bg-white/20 sm:inline">{{ ad.cta }} →</span>
    </div>
  </a>
</template>
