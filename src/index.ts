/**
 * Host 半部。
 *
 * 这个插件是纯浏览器侧的：没有任何 Host 侧服务要挂载。
 * 这个空 `apply` 的作用只是让 `dsh.bundle.patch` 里的条目能装进 cordis tree，
 * 从而让 `dsh.client` 声明的浏览器半部被加载。
 */

export function apply(): void {
  // 无 Host 侧行为。
}
