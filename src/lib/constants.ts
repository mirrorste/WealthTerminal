// 预置收支分类
export const DEFAULT_CATEGORIES = {
  expense: [
    { name: "餐饮", icon: "🍔" },
    { name: "交通", icon: "🚗" },
    { name: "购物", icon: "🛍️" },
    { name: "居家", icon: "🏠" },
    { name: "娱乐", icon: "🎮" },
    { name: "医疗", icon: "💊" },
    { name: "教育", icon: "📚" },
    { name: "通讯", icon: "📱" },
    { name: "其他", icon: "📦" },
  ],
  income: [
    { name: "工资", icon: "💼" },
    { name: "奖金", icon: "🎁" },
    { name: "理财", icon: "💰" },
    { name: "兼职", icon: "💻" },
    { name: "其他", icon: "💵" },
  ],
};

export const ACCOUNT_TYPES = [
  { value: "savings", label: "储蓄账户" },
  { value: "credit", label: "信用卡" },
  { value: "cash", label: "现金" },
  { value: "alipay", label: "支付宝" },
  { value: "wechat", label: "微信钱包" },
  { value: "other", label: "其他" },
];
