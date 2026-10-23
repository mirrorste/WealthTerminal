#!/usr/bin/env bash
# =============================================================================
# Wealth Terminal 一键部署脚本
# =============================================================================
# 用法:
#   ./deploy.sh              默认 Docker 方式部署
#   ./deploy.sh local        本地 Node.js 方式部署
#   ./deploy.sh stop         停止 Docker 容器
#   ./deploy.sh logs         查看 Docker 容器日志
#   PORT=8080 ./deploy.sh    指定服务端口（默认 3000）
# =============================================================================

set -euo pipefail

# 颜色定义
readonly C_RESET='\033[0m'
readonly C_GREEN='\033[0;32m'
readonly C_YELLOW='\033[1;33m'
readonly C_RED='\033[0;31m'
readonly C_BLUE='\033[0;34m'

# 配置
readonly SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly PORT="${PORT:-3000}"
readonly COMPOSE_FILE="${SCRIPT_DIR}/docker-compose.yml"
readonly ENV_FILE="${SCRIPT_DIR}/.env"
readonly ENV_EXAMPLE="${SCRIPT_DIR}/.env.example"
readonly COMPOSE_TIMEOUT=300  # 5 分钟
readonly HEALTH_CHECK_INTERVAL=2
readonly MAX_HEALTH_RETRIES=$((COMPOSE_TIMEOUT / HEALTH_CHECK_INTERVAL))

# =============================================================================
# 工具函数
# =============================================================================

log_info() {
    echo -e "${C_GREEN}[INFO]${C_RESET} $*"
}

log_warn() {
    echo -e "${C_YELLOW}[WARN]${C_RESET} $*"
}

log_error() {
    echo -e "${C_RED}[ERROR]${C_RESET} $*"
}

log_step() {
    echo -e "${C_BLUE}[STEP]${C_RESET} $*"
}

die() {
    log_error "$*"
    exit 1
}

# 生成强随机密钥
generate_secret() {
    local secret
    if command -v node &>/dev/null; then
        secret=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))" 2>/dev/null) || true
    fi
    if [[ -z "${secret:-}" ]] && command -v openssl &>/dev/null; then
        secret=$(openssl rand -hex 32 2>/dev/null) || true
    fi
    if [[ -z "${secret:-}" ]]; then
        die "无法生成随机密钥：node 和 openssl 均不可用，请手动安装其中之一"
    fi
    echo "$secret"
}

# 检查 .env 中是否已存在 JWT_SECRET
env_has_jwt_secret() {
    if [[ -f "$ENV_FILE" ]]; then
        grep -qE '^JWT_SECRET=' "$ENV_FILE"
        return $?
    fi
    return 1
}

# 获取 .env 中的 JWT_SECRET
get_existing_secret() {
    grep -E '^JWT_SECRET=' "$ENV_FILE" | cut -d'=' -f2- | sed 's/["'"'"']//g'
}

# 创建/更新 .env 文件，确保 JWT_SECRET 存在
ensure_env_file() {
    log_step "检查环境变量配置..."

    if env_has_jwt_secret; then
        local existing
        existing=$(get_existing_secret)
        if [[ -n "$existing" && "$existing" != "your-strong-random-secret-here" ]]; then
            log_info "检测到 .env 已包含 JWT_SECRET，沿用现有密钥"
            return 0
        else
            log_warn ".env 中 JWT_SECRET 为空或仍是占位值，将重新生成"
        fi
    fi

    # 创建 .env（基于示例）
    if [[ ! -f "$ENV_FILE" ]] && [[ -f "$ENV_EXAMPLE" ]]; then
        cp "$ENV_EXAMPLE" "$ENV_FILE"
        log_info "已从 .env.example 创建 .env"
    fi

    if [[ ! -f "$ENV_FILE" ]]; then
        die ".env 文件不存在且 .env.example 也不存在，请检查项目完整性"
    fi

    local new_secret
    new_secret=$(generate_secret)

    # 替换或追加 JWT_SECRET
    if grep -qE '^JWT_SECRET=' "$ENV_FILE"; then
        sed -i "s/^JWT_SECRET=.*/JWT_SECRET=${new_secret}/" "$ENV_FILE"
    else
        echo "JWT_SECRET=${new_secret}" >> "$ENV_FILE"
    fi

    chmod 600 "$ENV_FILE"
    log_info "已生成新的 JWT_SECRET 并写入 .env（权限已设为 600）"
}

# 等待服务就绪
wait_for_ready() {
    local url="http://localhost:${PORT}"
    log_step "等待服务就绪: ${url} ..."

    local retries=0
    while [[ $retries -lt $MAX_HEALTH_RETRIES ]]; do
        if curl -sf "$url" &>/dev/null; then
            log_info "服务已成功启动！"
            return 0
        fi
        retries=$((retries + 1))
        echo -n "."
        sleep "$HEALTH_CHECK_INTERVAL"
    done

    echo
    log_error "服务在 ${COMPOSE_TIMEOUT} 秒内未就绪"
    log_warn "排查建议："
    log_warn "  1. 检查 Docker 是否正常运行: docker ps"
    log_warn "  2. 查看容器日志: docker logs wealth-terminal"
    log_warn "  3. 检查端口 ${PORT} 是否被占用: lsof -i :${PORT}"
    log_warn "  4. 首次构建耗时较长，可手动延长等待时间后重试"
    return 1
}

# 打印部署成功信息
print_success() {
    echo
    echo "=========================================="
    echo -e "${C_GREEN}  Wealth Terminal 部署完成${C_RESET}"
    echo "=========================================="
    echo
    echo "  访问地址: http://localhost:${PORT}"
    echo
    echo "  数据卷位置:"
    echo "    - 数据库:    wealth-data (Docker 命名卷)"
    echo "    - 备份文件:  wealth-backups (Docker 命名卷)"
    echo
    echo "  常用命令:"
    echo "    ./deploy.sh stop   停止服务"
    echo "    ./deploy.sh logs   查看日志"
    echo "    docker logs -f wealth-terminal  实时跟踪日志"
    echo
    echo "=========================================="
}

# =============================================================================
# Docker 部署
# =============================================================================

deploy_docker() {
    log_step "开始 Docker 部署..."

    # 前置检查
    if ! command -v docker &>/dev/null; then
        die "未检测到 docker 命令，请先安装 Docker: https://docs.docker.com/get-docker/"
    fi

    if ! docker compose version &>/dev/null && ! docker-compose version &>/dev/null; then
        die "未检测到 docker compose，请先安装 Docker Compose"
    fi

    if [[ ! -f "$COMPOSE_FILE" ]]; then
        die "未找到 docker-compose.yml，请确认在项目根目录执行本脚本"
    fi

    # 检查 Docker 守护进程
    if ! docker info &>/dev/null; then
        die "Docker 守护进程未运行，请先启动 Docker 服务"
    fi

    # 密钥管理
    ensure_env_file

    # 更新 compose 端口映射（如果 PORT 不是 3000）
    local compose_cmd
    if docker compose version &>/dev/null; then
        compose_cmd="docker compose"
    else
        compose_cmd="docker-compose"
    fi

    # 导出 PORT 供 compose 使用（compose 中的 \${PORT} 占位符）
    export PORT

    log_step "构建并启动容器（端口: ${PORT}）..."
    $compose_cmd -f "$COMPOSE_FILE" up -d --build

    # 等待就绪
    if wait_for_ready; then
        print_success
    else
        die "部署失败，请按上方提示排查"
    fi
}

# =============================================================================
# 本地 Node.js 部署
# =============================================================================

deploy_local() {
    log_step "开始本地 Node.js 部署..."

    # 检查 Node.js
    if ! command -v node &>/dev/null; then
        die "未检测到 Node.js，请先安装 Node.js 18+"
    fi

    local node_version
    node_version=$(node --version | sed 's/v//')
    local major_version
    major_version=$(echo "$node_version" | cut -d'.' -f1)

    if [[ "$major_version" -lt 18 ]]; then
        die "Node.js 版本过低: ${node_version}，需要 18+"
    fi
    log_info "Node.js 版本: ${node_version}"

    # 检查 npm
    if ! command -v npm &>/dev/null; then
        die "未检测到 npm"
    fi

    cd "$SCRIPT_DIR"

    # 安装依赖
    log_step "安装依赖..."
    npm install

    # 环境变量
    ensure_env_file

    # 更新 .env 中的 DATABASE_URL 为本地开发路径（如果仍是 Docker 路径）
    if [[ -f "$ENV_FILE" ]]; then
        if grep -q 'DATABASE_URL=file:/app/data/wealth.db' "$ENV_FILE"; then
            sed -i 's|DATABASE_URL=file:/app/data/wealth.db|DATABASE_URL=file:./prisma/dev.db|' "$ENV_FILE"
            log_info "已将 DATABASE_URL 调整为本地开发路径"
        fi
    fi

    # Prisma 生成
    log_step "生成 Prisma Client..."
    npx prisma generate

    # 构建
    log_step "构建应用..."
    npm run build

    # 启动
    log_step "启动应用（端口: ${PORT}）..."
    log_info "按 Ctrl+C 停止服务"
    echo
    PORT="$PORT" npm start
}

# =============================================================================
# 子命令
# =============================================================================

cmd_stop() {
    log_step "停止服务..."
    local compose_cmd
    if docker compose version &>/dev/null; then
        compose_cmd="docker compose"
    else
        compose_cmd="docker-compose"
    fi
    $compose_cmd -f "$COMPOSE_FILE" down
    log_info "服务已停止"
}

cmd_logs() {
    log_step "查看容器日志..."
    if docker logs wealth-terminal 2>/dev/null; then
        :
    else
        die "无法查看日志，wealth-terminal 容器可能未运行"
    fi
}

# =============================================================================
# 主入口
# =============================================================================

main() {
    local cmd="${1:-docker}"

    case "$cmd" in
        docker|"")
            deploy_docker
            ;;
        local)
            deploy_local
            ;;
        stop)
            cmd_stop
            ;;
        logs)
            cmd_logs
            ;;
        -h|--help|help)
            sed -n '2,12p' "$0"
            ;;
        *)
            die "未知命令: $cmd\n用法: ./deploy.sh [docker|local|stop|logs]"
            ;;
    esac
}

main "$@"
