import { ChefHat } from 'lucide-react';

export default function LoadingScreen() {
  return (
    <div className="fixed inset-0 bg-white flex items-center justify-center z-50">
      <div className="flex flex-col items-center gap-4">
        <div className="w-14 h-14 bg-brand-500 rounded-2xl flex items-center justify-center animate-bounce">
          <ChefHat size={28} className="text-white" />
        </div>
        <p className="text-gray-500 text-sm font-medium">Loading FooDash...</p>
      </div>
    </div>
  );
}
