<template>
  <div class="admin-shell">
    <SidebarNav />
    <section class="admin-stage">
      <TopStatusBar />
      <main class="admin-content">
        <RouterView />
      </main>
    </section>
  </div>
</template>

<script setup lang="ts">
import { RouterView } from 'vue-router'
import SidebarNav from '../components/layout/SidebarNav.vue'
import TopStatusBar from '../components/layout/TopStatusBar.vue'
</script>

