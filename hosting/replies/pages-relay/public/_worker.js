export default {
  fetch(request, env) {
    return env.REPLIES.fetch(request)
  },
}
