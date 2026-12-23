// Linux test fixture only. The pinned Group Host binds IPv4 wildcard.
// Restrict its listener to loopback without changing the shipped binary.
#define _GNU_SOURCE
#include <dlfcn.h>
#include <errno.h>
#include <netinet/in.h>
#include <sys/socket.h>

int bind(int fd, const struct sockaddr *address, socklen_t length) {
    int (*bind_socket)(int, const struct sockaddr *, socklen_t) = dlsym(RTLD_NEXT, "bind");
    if (!bind_socket || !address || address->sa_family != AF_INET || length != sizeof(struct sockaddr_in)) {
        errno = EACCES;
        return -1;
    }
    struct sockaddr_in local = *(const struct sockaddr_in *)address;
    local.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    return bind_socket(fd, (const struct sockaddr *)&local, sizeof local);
}
