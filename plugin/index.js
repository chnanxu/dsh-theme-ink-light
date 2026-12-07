// dsh-theme-ink-light — Host half.
//
// 这个插件真正的活全在浏览器半部（client.js）：它只做两件事 —— 通过
// ctx.theme.overrideTokens 铺一层令牌，然后往 conversation.composer.dock
// 塞一个自带动效的组件。Host 侧不需要任何服务，所以 apply 是空的；
// 它存在只是为了能被 cordis 加载成一个 entry，从而让 dsh.client 声明的
// 浏览器半部被 dsh-client-modules 接上。

export function apply() {}
