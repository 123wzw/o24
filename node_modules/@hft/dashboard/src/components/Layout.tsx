import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Code2,
  AlertTriangle,
  BookOpen,
  Blocks,
  Zap,
  Menu,
  X,
  Activity,
  Shield
} from 'lucide-react';
import { cn } from '../utils/cn';

interface LayoutProps {
  children: React.ReactNode;
}

const navItems = [
  { path: '/', label: '仪表盘', icon: LayoutDashboard },
  { path: '/strategy', label: '策略编辑器', icon: Code2 },
  { path: '/alerts', label: '违规预警', icon: AlertTriangle },
  { path: '/orderbook', label: '订单簿', icon: BookOpen },
  { path: '/blockchain', label: '区块链', icon: Blocks },
  { path: '/lightning', label: '闪电网络', icon: Zap },
  { path: '/compliance', label: '合规中心', icon: Shield },
];

export default function Layout({ children }: LayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const location = useLocation();

  return (
    <div className="min-h-screen bg-dark-900 flex">
      <aside
        className={cn(
          'fixed lg:static inset-y-0 left-0 z-50 flex flex-col bg-dark-800 border-r border-dark-600 transition-all duration-300',
          sidebarOpen ? 'w-64' : 'w-0 lg:w-20'
        )}
      >
        <div className="flex items-center justify-between h-16 px-4 border-b border-dark-600">
          {sidebarOpen && (
            <div className="flex items-center gap-2">
              <Activity className="w-8 h-8 text-accent-primary" />
              <span className="text-xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">
                HFT Chain
              </span>
            </div>
          )}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 rounded-lg hover:bg-dark-700 transition-colors"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={cn(
                  'flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200',
                  isActive
                    ? 'bg-accent-primary/20 text-accent-primary border-l-4 border-accent-primary'
                    : 'text-gray-400 hover:bg-dark-700 hover:text-gray-100'
                )}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                {sidebarOpen && <span className="font-medium">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {sidebarOpen && (
          <div className="p-4 border-t border-dark-600">
            <div className="glass-panel p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center">
                  <span className="text-white font-bold">A</span>
                </div>
                <div>
                  <p className="font-medium">Admin</p>
                  <p className="text-xs text-gray-400">管理员</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </aside>

      <main className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-dark-800/50 backdrop-blur-sm border-b border-dark-600 px-6 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold">
              {navItems.find((item) => item.path === location.pathname)?.label || '仪表盘'}
            </h1>
            <p className="text-sm text-gray-400">
              高频交易区块链金融系统
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-accent-success/20 rounded-full">
              <span className="w-2 h-2 rounded-full bg-accent-success animate-pulse" />
              <span className="text-sm text-accent-success">系统运行中</span>
            </div>
          </div>
        </header>

        <div className="flex-1 p-6 overflow-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
