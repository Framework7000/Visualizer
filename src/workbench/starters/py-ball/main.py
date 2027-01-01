import pygame

pygame.init()
screen = pygame.display.set_mode((480, 320))
clock = pygame.time.Clock()

x, y = 100, 80
dx, dy = 4, 3
paddle = 200
running = True

while running:
    for event in pygame.event.get():
        if event.type == pygame.QUIT:
            running = False

    keys = pygame.key.get_pressed()
    if keys[pygame.K_LEFT]:
        paddle -= 7
    if keys[pygame.K_RIGHT]:
        paddle += 7

    x += dx
    y += dy
    if x < 12 or x > 468:
        dx = -dx
    if y < 12 or (y > 284 and paddle < x < paddle + 90):
        dy = -dy
    if y > 340:
        x, y = 240, 60

    screen.fill((20, 16, 40))
    pygame.draw.circle(screen, (255, 202, 58), (x, y), 12)
    pygame.draw.rect(screen, (139, 92, 246), (paddle, 296, 90, 12))
    pygame.display.flip()
    clock.tick(60)
