import { LucideIcon, TrendingUp, TrendingDown } from 'lucide-react';
import { cn } from '../utils/cn';

interface StatCardProps {
  title: string;
  value: string;
  change: string;
  isPositive: boolean;
  icon: LucideIcon;
  color: string;
}

export default function StatCard({ title, value, change, isPositive, icon: Icon, color }: StatCardProps) {
  return (
    <div className="glass-panel p-6 hover:border-dark-500 transition-colors">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-gray-400 mb-1">{title}</p>
          <p className="text-2xl font-bold">{value}</p>
          <div className="flex items-center gap-1 mt-2">
            {isPositive ? (
              <TrendingUp className="w-4 h-4 text-accent-success" />
            ) : (
              <TrendingDown className="w-4 h-4 text-accent-danger" />
            )}
            <span
              className={cn(
                'text-sm font-medium',
                isPositive ? 'text-accent-success' : 'text-accent-danger'
              )}
            >
              {change}
            </span>
          </div>
        </div>
        <div className={cn('p-3 rounded-lg bg-dark-700', color)}>
          <Icon className="w-6 h-6" />
        </div>
      </div>
    </div>
  );
}
